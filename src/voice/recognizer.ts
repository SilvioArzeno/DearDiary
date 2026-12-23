// The phone's speech recognizer, made to behave like one long recording:
// it only stops when we stop it. System recognizers end by themselves after a pause
// or about a minute; we restart them silently and keep every word.
import { Platform } from 'react-native';
import { ExpoSpeechRecognitionModule as SR, type ExpoSpeechRecognitionOptions } from 'expo-speech-recognition';
import { SPEECH_LOCALES } from '@/config';
import { Session, fullText, type Platform as P } from './join';

export type CutReason = 'permission' | 'unavailable' | 'network' | 'call' | 'audio' | 'system' | 'busy';

type Callbacks = {
  onText: (text: string) => void; // live transcript, whole utterance so far
  onCut: (reason: CutReason, kept: string) => void; // the system stopped us for good
};

const platform: P = Platform.OS === 'ios' || Platform.OS === 'android' || Platform.OS === 'web' ? Platform.OS : 'other';

let cb: Callbacks | null = null;
let active = false;
let kept = ''; // words from earlier recognizer sessions in this utterance
let session: Session | null = null;
let lastError = '';
let startedAt = 0;
let quick = 0; // sessions that ended almost immediately, in a row
let networkFails = 0;
let restarts = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let locales: string[] | null = null; // supported, in our preference order
let localeIndex = 0;
let onDevice = false;
let context: string[] = [];
let pendingAborts = 0; // 'end' events still to come from sessions we aborted

const current = () => fullText(kept, session);

SR.addListener('result', (e) => {
  if (!active || !session) return;
  const t = e.results[0]?.transcript ?? '';
  session.result(t, e.isFinal);
  quick = 0;
  networkFails = 0;
  cb?.onText(current());
});
// A new session has started, so any 'end' from an aborted one has already come or never will.
SR.addListener('start', () => {
  pendingAborts = 0;
});
SR.addListener('error', (e) => {
  lastError = e.error;
});
SR.addListener('end', () => {
  if (pendingAborts > 0) {
    pendingAborts--;
    return;
  }
  if (!active) return;
  // Keep what this session heard before starting the next one.
  kept = current();
  session = null;
  const err = lastError;
  lastError = '';
  const short = Date.now() - startedAt < 700;
  quick = short ? quick + 1 : 0;
  switch (err) {
    case 'not-allowed':
      if (onDevice) {
        onDevice = false; // the on-device model is missing after all: use the network recognizer
        return restart(30);
      }
      return cut('permission');
    case 'service-not-allowed':
      return cut('unavailable');
    case 'language-not-supported':
      if (locales && localeIndex < locales.length - 1) {
        localeIndex++;
        return restart(30);
      }
      return cut('unavailable');
    case 'interrupted':
      return cut('call');
    case 'audio-capture':
      return cut('audio');
    case 'network':
      if (++networkFails > 4) return cut('network');
      return restart(1500);
  }
  // no-speech, speech-timeout, nomatch, busy, client, a normal end after a pause:
  // carry on. Back off if the recognizer keeps dying instantly.
  if (quick > 15) return cut(err === 'busy' || err === 'too-many-requests' ? 'busy' : 'system');
  restart(quick > 2 ? 500 : 30);
});

function restart(ms: number) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    if (active) {
      restarts++;
      begin();
    }
  }, ms);
}

function cut(reason: CutReason) {
  const words = current();
  stopNative();
  cb?.onCut(reason, words);
}

function stopNative() {
  active = false;
  if (timer) clearTimeout(timer);
  timer = null;
  if (session) pendingAborts++;
  session = null;
  try {
    SR.abort();
  } catch {}
}

async function pickLocales() {
  if (locales) return;
  try {
    const { locales: supported, installedLocales } = await SR.getSupportedLocales({});
    const norm = (l: string) => l.replace('_', '-').toLowerCase();
    const sup = new Set(supported.map(norm));
    const found = SPEECH_LOCALES.filter((l) => sup.has(l.toLowerCase()));
    locales = found.length ? found : SPEECH_LOCALES.slice();
    const inst = new Set(installedLocales.map(norm));
    onDevice = SR.supportsOnDeviceRecognition() && inst.has(locales[0].toLowerCase());
  } catch {
    // Android 12 and below cannot list locales: try them in order and fall back on errors.
    locales = SPEECH_LOCALES.slice();
    onDevice = false;
  }
}

function begin() {
  session = new Session(platform);
  startedAt = Date.now();
  const options: ExpoSpeechRecognitionOptions = {
    lang: (locales ?? SPEECH_LOCALES)[localeIndex],
    interimResults: true,
    continuous: true,
    maxAlternatives: 1,
    requiresOnDeviceRecognition: onDevice,
    addsPunctuation: false,
    contextualStrings: context,
    iosTaskHint: 'dictation',
    androidIntentOptions: {
      // Ask Android to tolerate long pauses; we restart anyway if it ignores this.
      EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 60_000,
      EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 60_000,
      EXTRA_MASK_OFFENSIVE_WORDS: false,
    },
  };
  try {
    SR.start(options);
  } catch {
    cut('unavailable');
  }
}

export type StartResult = 'ok' | 'permission' | 'unavailable';

// Starts listening. `from` is text kept from an interrupted attempt: new words are added to it.
export async function start(from: string, contextual: string[], callbacks: Callbacks): Promise<StartResult> {
  if (!SR.isRecognitionAvailable()) return 'unavailable';
  const perm = await SR.requestPermissionsAsync();
  if (!perm.granted) return 'permission';
  await pickLocales();
  cb = callbacks;
  kept = from;
  context = contextual.slice(0, 100);
  quick = networkFails = restarts = 0;
  lastError = '';
  active = true;
  begin();
  return 'ok';
}

// Second tap: everything heard so far, including words that are not final yet.
export function finish(): { text: string; restarts: number } {
  const text = current();
  stopNative();
  cb = null;
  return { text, restarts };
}

// We stop it ourselves (app in background, Apagar): keep the words.
export function interrupt(): string {
  const text = current();
  stopNative();
  cb = null;
  return text;
}

export const isListening = () => active;
