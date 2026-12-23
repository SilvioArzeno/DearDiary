// Permission to send what she says to Claude. Shown before the first request, from
// onboarding, from Settings, and when the server answers "consent_required".
import { useEffect, useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pill, T } from '@/components/ui';
import { color, font, space } from '@/theme';
import { LEGAL } from '@/config';
import { s } from '@/strings';
import { track } from '@/analytics';
import { setConsent } from '@/auth';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function Consent() {
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => track('screen_viewed', { screen: 'consent' }), []);

  const answer = async (yes: boolean) => {
    setBusy(true);
    const r = await setConsent(yes);
    setBusy(false);
    if (!r.ok) return setMsg(s.auth.errors[r.error]);
    if (!yes) {
      setMsg(s.consent.declined);
      setTimeout(leave, 2500);
      return;
    }
    leave();
  };

  return (
    <ScrollView
      style={{ backgroundColor: color.background }}
      contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24, paddingHorizontal: space.side, gap: 14, maxWidth: 600, width: '100%', alignSelf: 'center' }}
    >
      <Text accessibilityRole="header" style={{ fontFamily: font.display, fontSize: 36, lineHeight: 44, color: color.ink }}>
        {s.consent.title}
      </Text>
      {s.consent.body.map((line) => (
        <T key={line} style={{ fontSize: 19, lineHeight: 28 }}>
          {line}
        </T>
      ))}
      <Pill label={s.consent.more} kind="plain" accessibilityRole="link" onPress={() => Linking.openURL(LEGAL.privacy)} />
      <View style={{ flex: 1 }} />
      {!!msg && (
        <T accessibilityRole="alert" style={{ fontSize: 18, lineHeight: 26, color: color.hot }}>
          {msg}
        </T>
      )}
      <Pill label={s.consent.accept} disabled={busy} onPress={() => answer(true)} />
      <Pill label={s.consent.decline} kind="soft" disabled={busy} onPress={() => answer(false)} />
    </ScrollView>
  );
}
