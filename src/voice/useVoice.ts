// The voice state machine behind the dock.
//   off ──tap──▶ listening ──tap (send)──▶ thinking ──▶ off
//                                               └──(she asked to hear it)──▶ speaking ──▶ off
// One tap turns the mic on; only another tap turns it off and sends. No silence timer,
// no time limit, no automatic sending. What she said is kept until it is sent
// successfully or she presses "Borrar".
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { addDays, fastPath, key, listReply, selectRelevant, type LogEntry, type Turn } from '@core';
import * as store from '@/data/store';
import { settings } from '@/data/settings';
import { understand, type FailCode } from '@/ai/understand';
import { DEFAULTS } from '@/config';
import { s } from '@/strings';
import type { Action, Mode } from '@/components/Dock';
import * as rec from './recognizer';
import { speak, stopSpeaking } from './speak';
import { wordCount } from './join';
import { track } from '@/analytics';
import { router } from 'expo-router';
import { auth, configured } from '@/auth';
import { flag } from '@/analytics/posthog';
import { billingConfigured } from '@/billing';

const KEEP_AWAKE = 'listening';
const now = () => {
  const d = new Date();
  return { today: key(d), time: String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') };
};
const tz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
};

type Hooks = { onShow: (day: string) => void; onFirstTimedItem?: () => void };

export function useVoice({ onShow, onFirstTimedItem }: Hooks) {
  const [mode, setModeState] = useState<Mode>('off');
  const [text, setText] = useState(s.hello);
  const [you, setYou] = useState<string | null>(null);
  const [kept, setKept] = useState(''); // words waiting: interrupted, stopped, or failed to send
  const [failed, setFailed] = useState(false);
  const [pend, setPend] = useState(''); // a question from Claude waiting for her answer
  const canUndo = store.useAgenda((x) => x.canUndo);
  const modeRef = useRef<Mode>('off');
  const lastTap = useRef(0);
  const hist = useRef<Turn[]>([]);
  const listenStart = useRef(0);
  const source = useRef<'tap' | 'app_open'>('tap');

  const setMode = (m: Mode) => {
    modeRef.current = m;
    setModeState(m);
    if (m === 'listening') activateKeepAwakeAsync(KEEP_AWAKE).catch(() => {});
    else deactivateKeepAwake(KEEP_AWAKE).catch(() => {});
  };

  // ---------- understanding ----------

  const fail = (said: string, code: FailCode) => {
    setKept(said);
    setFailed(true);
    setYou(s.you(said));
    setText(s.fail[code]);
    track('voice_failed', { reason: code });
    if (code === 'limit') track('limit_reached', {});
    // Her words stay in the dock; after she accepts she can tap Reintentar.
    if (code === 'consent') router.push('/consent');
    if (code === 'limit' && flag('paywall_enabled') && billingConfigured) router.push('/paywall?reason=limit');
  };

  const send = useCallback(
    async (said: string, meta: { seconds: number; restarts: number }) => {
      setMode('thinking');
      setYou(s.you(said));
      setText(s.understanding);
      store.clearLog();
      track('voice_sent', { seconds: meta.seconds, words: wordCount(said), restarts: meta.restarts });
      const { today, time } = now();
      let reply = '';
      let loud = settings().readAloud;

      const fast = fastPath(said, today);
      if (fast?.kind === 'undo') {
        const u = await store.undo();
        if (u.ok) track('undo_used', { seconds: u.seconds, source: 'voice' });
        track('fast_path_used', { kind: 'undo' });
        reply = u.ok ? s.undone : s.nothingToUndo;
      } else if (fast?.kind === 'list') {
        track('fast_path_used', { kind: 'list' });
        reply = listReply(store.items(), fast.from, fast.to, today);
        loud ||= fast.voz;
        onShow(fast.from);
      } else if (configured && auth().session && !auth().consent) {
        setMode('off');
        fail(said, 'consent');
        return;
      } else {
        const res = await understand({
          said,
          today,
          time,
          tz: tz(),
          items: selectRelevant(store.items(), said, today),
          hist: hist.current.slice(-8),
        });
        if (!res.ok) {
          setMode('off');
          return fail(said, res.code);
        }
        const v = res.answer;
        loud ||= v.voz;
        if (v.ops.some((o) => (o as { op?: string })?.op === 'undo')) {
          const u = await store.undo();
          if (u.ok) track('undo_used', { seconds: u.seconds, source: 'voice' });
          reply = u.ok ? v.reply || s.undone : s.nothingToUndo;
          hist.current.push({ u: said, a: reply });
        } else {
          const hadTimed = Object.values(store.items()).some((x) => x.h && !x.del);
          const r = await store.run(v.ops, 'voice', today);
          reportAI(r.log, r.bad, !!v.ask, res.ms);
          const show = v.show || r.log[0]?.on;
          if (show) onShow(show);
          reply = v.reply;
          if (r.bad) reply = (r.log.length ? reply + ' Ojo: ' : '') + s.someNotSaved(r.bad);
          if (v.ask) reply = (reply + ' ' + v.ask).trim();
          setPend(v.ask);
          hist.current.push({ u: said, a: reply, ids: r.log.map((l) => l.x.id) });
          if (!hadTimed && r.log.some((l) => l.k === 'Anotado' && l.x.h)) onFirstTimedItem?.();
        }
      }
      setKept('');
      setFailed(false);
      setYou(null);
      setText(reply || s.notUnderstood);
      if (reply && loud) {
        setMode('speaking');
        await speak(reply);
      }
      setMode('off');
    },
    [onShow, onFirstTimedItem],
  );

  // ---------- listening ----------

  const onCut = useCallback((reason: rec.CutReason, words: string) => {
    setKept(words);
    setMode('off');
    const msg =
      reason === 'permission'
        ? s.voiceErrors.permission
        : reason === 'unavailable'
          ? s.voiceErrors.unavailable
          : reason === 'network'
            ? s.voiceErrors.network
            : reason === 'busy'
              ? s.voiceErrors.busy
              : reason === 'call'
                ? s.interrupted.call
                : reason === 'audio'
                  ? s.interrupted.audio
                  : s.interrupted.system;
    setText(msg + (words ? s.keptSuffix : ''));
    setYou(words ? s.you(words) : null);
    track('voice_interrupted', { reason });
  }, []);

  const startListening = useCallback(
    async (from: 'tap' | 'app_open') => {
      source.current = from;
      setMode('listening');
      setFailed(false);
      setYou(null);
      store.clearLog();
      setText(kept || pend || s.listeningEmpty);
      // With VoiceOver/TalkBack on, let the screen reader finish its own announcement
      // first, so its voice does not end up in the transcript.
      if (await AccessibilityInfo.isScreenReaderEnabled()) await new Promise((r) => setTimeout(r, 1200));
      if (modeRef.current !== 'listening') return;
      const today = key(new Date());
      const upcoming = Object.values(store.items())
        .filter((x) => !x.del && (x.rep || (x.d >= today && x.d <= addDays(today, 60))))
        .map((x) => x.t);
      listenStart.current = Date.now();
      const r = await rec.start(kept, [...new Set(upcoming)], {
        onText: (t) => modeRef.current === 'listening' && setText(t),
        onCut,
      });
      if (r !== 'ok') {
        setMode('off');
        setText(r === 'permission' ? s.voiceErrors.permission : s.voiceErrors.unavailable);
        track('voice_failed', { reason: r });
        return;
      }
      track('voice_started', { source: from });
    },
    [kept, pend, onCut],
  );

  const finishAndSend = useCallback(() => {
    const { text: said, restarts } = rec.finish();
    const seconds = Math.round((Date.now() - listenStart.current) / 1000);
    if (!said) {
      setMode('off');
      setKept('');
      setText(s.nothingHeard);
      return;
    }
    setPend('');
    send(said, { seconds, restarts });
  }, [send]);

  const onMic = useCallback(() => {
    const t = Date.now();
    if (t - lastTap.current < DEFAULTS.doubleTapMs) return; // an accidental double tap does not stop it
    lastTap.current = t;
    const m = modeRef.current;
    if (m === 'off') startListening('tap');
    else if (m === 'listening') finishAndSend();
    else if (m === 'speaking') stopSpeaking();
  }, [startListening, finishAndSend]);

  // Apagar: stop without sending, keep the words.
  const stopListening = useCallback(() => {
    const words = rec.interrupt();
    setMode('off');
    setKept(words);
    setYou(words ? s.you(words) : null);
    setText(words ? s.stoppedKept : s.hello);
  }, []);

  // Never listen in the background: stop and keep the words when the app leaves the screen.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active' && modeRef.current === 'listening') {
        const words = rec.interrupt();
        setMode('off');
        setKept(words);
        setYou(words ? s.you(words) : null);
        setText(s.interrupted.background + (words ? s.keptSuffix : ''));
        track('voice_interrupted', { reason: 'background' });
      }
      if (st !== 'active' && modeRef.current === 'speaking') stopSpeaking();
    });
    return () => sub.remove();
  }, []);

  // ---------- dock ----------

  let left: Action = null,
    right: Action = null;
  if (mode === 'listening') left = { label: s.stop, onPress: stopListening };
  else if (mode === 'off' && kept) {
    left = failed
      ? {
          label: s.retry,
          onPress: () => {
            track('voice_retry', {});
            send(kept, { seconds: 0, restarts: 0 });
          },
        }
      : { label: s.send, onPress: () => send(kept, { seconds: 0, restarts: 0 }) };
    right = {
      label: s.discard,
      onPress: () => {
        setKept('');
        setFailed(false);
        setYou(null);
        setText(s.discarded);
      },
    };
  } else if (mode === 'off' && canUndo)
    right = {
      label: s.undo,
      onPress: async () => {
        const u = await store.undo();
        if (u.ok) track('undo_used', { seconds: u.seconds, source: 'touch' });
        store.clearLog();
        setText(u.ok ? s.undone : s.nothingToUndo);
      },
    };

  const status = mode === 'off' && pend ? s.tapToAnswer : s.status[mode];

  return {
    dock: { mode, text, you, status, left, right, onMic },
    startListening,
    // Debug builds only: lets end-to-end tests "say" something (automated tests cannot speak).
    sendText: (t: string) => send(t, { seconds: 0, restarts: 0 }),
  };
}

function reportAI(log: LogEntry[], bad: number, asked: boolean, ms: number) {
  const n = (k: LogEntry['k']) => log.filter((l) => l.k === k).length;
  track('ai_result', {
    added: n('Anotado'),
    updated: n('Cambiado'),
    done: n('Hecho') + n('Pendiente'),
    deleted: n('Borrado') + n('Quitado solo ese día') + n('Quitado desde ese día'),
    duplicates: n('Ya estaba'),
    rejected: bad,
    asked,
    latency_ms: ms,
  });
}
