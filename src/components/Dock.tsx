// The fixed wine dock: recent changes, what she said, the message or live transcript,
// the mic button (a Send arrow while listening), two side actions and a status label.
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, ScrollView, View, useWindowDimensions, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hora, largo, repText, type LogEntry } from '@core';
import { Icon } from './Icon';
import { Btn, T } from './ui';
import { color, font, radius, space } from '@/theme';
import { s } from '@/strings';

export type Mode = 'off' | 'listening' | 'thinking' | 'speaking';
export type Action = { label: string; onPress: () => void } | null;

type Props = {
  mode: Mode;
  text: string;
  you: string | null;
  log: LogEntry[];
  status: string;
  left: Action;
  right: Action;
  onMic: () => void;
  onLayout?: (e: LayoutChangeEvent) => void;
};

function useReducedMotion() {
  const r = useRef(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((v) => (r.current = v));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => (r.current = v));
    return () => sub.remove();
  }, []);
  return r;
}

function useLoop(on: boolean, duration: number, reverse: boolean) {
  const v = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!on || reduced.current) {
      v.setValue(0);
      return;
    }
    const anim = reverse
      ? Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration, useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration, useNativeDriver: true })]))
      : Animated.loop(Animated.timing(v, { toValue: 1, duration, useNativeDriver: true }));
    anim.start();
    return () => anim.stop();
  }, [on, duration, reverse, v, reduced]);
  return v;
}

export function Dock({ mode, text, you, log, status, left, right, onMic, onLayout }: Props) {
  const bottom = useSafeAreaInsets().bottom;
  const { height } = useWindowDimensions();
  const listening = mode === 'listening';
  const pulse = useLoop(listening, 1500, false);
  const blink = useLoop(mode === 'thinking', 700, true);
  const textRef = useRef<ScrollViewInstance>(null);

  const side = (a: Action, align: 'flex-start' | 'flex-end') => (
    <View style={{ flex: 1, alignItems: align }}>
      {a ? (
        <Btn onPress={a.onPress} style={{ paddingHorizontal: 8 }}>
          <T style={{ fontFamily: font.semibold, fontSize: 15, color: color.dockButton }}>{a.label}</T>
        </Btn>
      ) : null}
    </View>
  );

  return (
    <View
      onLayout={onLayout}
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: color.wine,
        borderTopLeftRadius: radius.dock,
        borderTopRightRadius: radius.dock,
        paddingTop: 18,
        paddingHorizontal: space.side,
        paddingBottom: Math.max(18, bottom),
      }}
    >
      <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', alignItems: 'stretch' }}>
        {log.length ? (
          <ScrollView style={{ maxHeight: height * 0.2, marginBottom: 12 }} accessibilityLabel={s.recentChanges}>
            {log.slice(0, 20).map((l, i) => (
              <T key={i} style={{ paddingVertical: 4, fontSize: 15, lineHeight: 21, color: color.dockText }}>
                <T style={{ fontFamily: font.semibold, fontSize: 15, color: color.dockLog }}>{l.k}: </T>
                {s.logLine(l.k, l.x.t, largo(l.on), l.x.h ? hora(l.x.h) : null, l.x.rep && !l.gone ? repText(l.x) : null)}
              </T>
            ))}
          </ScrollView>
        ) : null}
        {you ? (
          <T numberOfLines={1} style={{ marginBottom: 2, color: color.dockSoft, fontSize: 14, lineHeight: 20, textAlign: 'center' }}>
            {you}
          </T>
        ) : null}
        <ScrollView ref={textRef} style={{ maxHeight: height * 0.24, marginBottom: 14 }} onContentSizeChange={() => textRef.current?.scrollToEnd({ animated: false })}>
          <T
            accessibilityLiveRegion="polite"
            // The live transcript changes constantly; announcing it would make VoiceOver talk over her.
            accessibilityElementsHidden={listening}
            importantForAccessibility={listening ? 'no-hide-descendants' : 'auto'}
            style={
              listening
                ? { fontFamily: font.display, fontSize: 21, lineHeight: 26, color: color.dockText, textAlign: 'center' }
                : { fontSize: 17, lineHeight: 23, color: color.dockText, textAlign: 'center' }
            }
          >
            {text}
          </T>
        </ScrollView>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {side(mode === 'thinking' ? null : left, 'flex-start')}
          <View style={{ width: 72, height: 72, alignItems: 'center', justifyContent: 'center' }}>
            {listening ? (
              <Animated.View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  width: 72,
                  height: 72,
                  borderRadius: 36,
                  backgroundColor: color.mic,
                  opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
                  transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.67] }) }],
                }}
              />
            ) : null}
            <Btn
              onPress={onMic}
              accessibilityLabel={s.micLabel[mode]}
              accessibilityHint={listening ? s.status.listening : undefined}
              style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: listening ? '#fff' : color.mic }}
            >
              <Animated.View style={{ opacity: blink.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }) }}>
                <Icon name={listening ? 'send' : 'mic'} size={32} color={color.micIcon} />
              </Animated.View>
            </Btn>
          </View>
          {side(mode === 'thinking' ? null : right, 'flex-end')}
        </View>
        <T style={{ marginTop: 8, fontSize: 13, lineHeight: 18, color: color.dockSoft, textAlign: 'center' }}>{status}</T>
      </View>
    </View>
  );
}
