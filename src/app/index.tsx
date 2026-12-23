import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { AppState, PanResponder, ScrollView, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MES, addDays, fromKey, isDone, key, monday, plus, type Item } from '@core';
import { Header } from '@/components/Header';
import { WeekView } from '@/components/WeekView';
import { MonthView } from '@/components/MonthView';
import { Help } from '@/components/Help';
import { Dock } from '@/components/Dock';
import * as store from '@/data/store';
import { useAgenda } from '@/data/store';
import { NARROW_MONTH, WIDE, color, space } from '@/theme';
import { useVoice } from '@/voice/useVoice';
import { settings } from '@/data/settings';
import { track } from '@/analytics';
import { s } from '@/strings';
import { onOpenDay } from '@/notify';

const todayKey = () => key(new Date());

// Keeps "today" right when the date changes while the app is open or in the background.
function useToday() {
  const [t, setT] = useState(todayKey);
  useEffect(() => {
    const tick = () => setT(todayKey());
    const id = setInterval(tick, 30_000);
    const sub = AppState.addEventListener('change', (st) => st === 'active' && tick());
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, []);
  return t;
}

// One week, or to the first day of the next or previous month.
function shift(k: string, n: number, month: boolean) {
  const d = fromKey(k);
  return month ? key(new Date(d.getFullYear(), d.getMonth() + n, 1)) : addDays(k, 7 * n);
}

export default function Main() {
  const { width } = useWindowDimensions();
  const today = useToday();
  const [cur, setCur] = useState(today);
  const [month, setMonth] = useState(false);
  const [dockH, setDockH] = useState(230);
  const items = useAgenda((x) => x.items);
  const hot = useAgenda((x) => x.hot);
  const log = useAgenda((x) => x.log);
  const voice = useVoice({
    onShow: (k) => {
      setCur(k);
      setMonth(false);
    },
  });

  // A tapped notification opens the week of its day.
  useEffect(
    () =>
      onOpenDay((k) => {
        setCur(k);
        setMonth(false);
      }),
    [],
  );

  // If she was looking at today when the date changed, follow it.
  const lastToday = useRef(today);
  useEffect(() => {
    if (cur === lastToday.current) setCur(today);
    lastToday.current = today;
  }, [today, cur]);

  const c = fromKey(cur),
    m = monday(c),
    e = plus(m, 6);
  const title = MES[c.getMonth()] + ' ' + c.getFullYear();
  const subtitle = month
    ? s.monthHint
    : s.weekOf(`${m.getDate()}${m.getMonth() !== e.getMonth() ? ' de ' + MES[m.getMonth()] : ''}`, `${e.getDate()} de ${MES[e.getMonth()]}`);

  const move = (n: number) => setCur((k) => shift(k, n, month));
  // Rebuilt when the view changes, since a swipe moves a week or a month.
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > 2 * Math.abs(g.dy),
        onPanResponderRelease: (_, g) => {
          if (g.dx < -60) setCur((k) => shift(k, 1, month));
          else if (g.dx > 60) setCur((k) => shift(k, -1, month));
        },
      }),
    [month],
  );

  const onDone = (x: Item, k: string) => {
    store.run([{ op: 'done', id: x.id, on: k, done: !isDone(x, k) }], 'touch', today);
  };
  const onDelete = (x: Item, k: string) => {
    store.run([{ op: 'delete', id: x.id, on: k, scope: x.rep ? 'one' : 'all' }], 'touch', today);
  };

  // "Empezar a escuchar al abrir": opening the app counts as the first tap.
  const listenOnOpen = useEffectEvent(() => {
    const st = settings();
    if (st.listenOnOpen && st.onboarded && voice.dock.mode === 'off') voice.startListening('app_open');
  });
  useEffect(() => {
    listenOnOpen();
    const sub = AppState.addEventListener('change', (a) => a === 'active' && listenOnOpen());
    track('screen_viewed', { screen: 'main' });
    return () => sub.remove();
  }, []);

  // Debug and end-to-end builds only: miagenda://?say=... sends text as if she had said it.
  const { say } = useLocalSearchParams<{ say?: string }>();
  const sendSaid = useEffectEvent((t: string) => voice.sendText(t));
  useEffect(() => {
    if (say && (__DEV__ || process.env.EXPO_PUBLIC_E2E === '1')) sendSaid(say);
  }, [say]);

  const wide = width >= WIDE;
  return (
    <View style={{ flex: 1, backgroundColor: color.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: dockH + 16 }}>
        <Header
          title={title}
          subtitle={subtitle}
          month={month}
          onPrev={() => move(-1)}
          onNext={() => move(1)}
          onToday={() => setCur(today)}
          onWeek={() => setMonth(false)}
          onMonth={() => setMonth(true)}
          onSettings={() => router.push('/settings')}
        />
        <View {...swipe.panHandlers} style={{ width: '100%', maxWidth: 1240, alignSelf: 'center', paddingHorizontal: space.side }}>
          {month ? (
            <MonthView
              items={items}
              cur={cur}
              today={today}
              width={width}
              narrow={width <= NARROW_MONTH}
              onPick={(k) => {
                setMonth(false);
                setCur(k);
              }}
            />
          ) : (
            <WeekView items={items} mondayKey={key(m)} today={today} hot={hot} wide={wide} onDone={onDone} onDelete={onDelete} />
          )}
          <Help wide={width >= 600} />
        </View>
      </ScrollView>
      <Dock
        {...voice.dock}
        log={log}
        onLayout={(ev) => setDockH(ev.nativeEvent.layout.height)}
      />
    </View>
  );
}
