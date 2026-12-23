// The paywall. Shown only while the paywall_enabled flag is on: when she reaches the free
// daily limit, or from Settings. Prices come from the store, never from the code.
import { useEffect, useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pill, T } from '@/components/ui';
import { color, font, radius, space } from '@/theme';
import { LEGAL } from '@/config';
import { s } from '@/strings';
import { track } from '@/analytics';
import { buy, plans, restore, type Plan } from '@/billing';

const P = s.paywall;
const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function Paywall() {
  const insets = useSafeAreaInsets();
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const [list, setList] = useState<Plan[] | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [bought, setBought] = useState(false);

  useEffect(() => {
    track('screen_viewed', { screen: 'paywall' });
    track('paywall_shown', { reason: reason === 'limit' ? 'limit' : 'settings' });
    plans().then(setList, () => setList([]));
  }, [reason]);

  const close = () => {
    track('paywall_closed', { purchased: bought });
    leave();
  };

  const choose = async (p: Plan) => {
    setBusy(true);
    setMsg('');
    track('purchase_started', { period: p.period });
    const r = await buy(p);
    setBusy(false);
    if (r === 'ok') {
      setBought(true);
      setMsg(P.thanks);
    } else {
      track('purchase_failed', { period: p.period, cancelled: r === 'cancelled' });
      if (r === 'failed') setMsg(P.failed);
    }
  };

  const label = (p: Plan) => (p.period === 'monthly' ? P.monthly(p.price) : P.yearly(p.price));
  return (
    <ScrollView
      style={{ backgroundColor: color.background }}
      contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24, paddingHorizontal: space.side, gap: 14, maxWidth: 600, width: '100%', alignSelf: 'center' }}
    >
      <Text accessibilityRole="header" style={{ fontFamily: font.display, fontSize: 36, lineHeight: 44, color: color.ink }}>
        {P.title}
      </Text>
      {reason === 'limit' && <T style={{ fontSize: 19, lineHeight: 28 }}>{P.reasonLimit}</T>}
      <View style={{ gap: 8, padding: 18, borderRadius: radius.card, backgroundColor: color.tint }}>
        {P.benefits.map((b) => (
          <T key={b} style={{ fontSize: 18, lineHeight: 26 }}>
            {'• ' + b}
          </T>
        ))}
      </View>
      <T style={{ fontSize: 17, lineHeight: 25, color: color.soft }}>{P.free}</T>

      {!!msg && (
        <T accessibilityRole="alert" style={{ fontSize: 18, lineHeight: 26, color: color.hot }}>
          {msg}
        </T>
      )}

      {bought ? (
        <Pill label={s.settingsScreen.close} onPress={close} />
      ) : list === null ? (
        <T style={{ fontSize: 18 }}>{P.loading}</T>
      ) : list.length === 0 ? (
        <T style={{ fontSize: 18 }}>{P.unavailable}</T>
      ) : (
        list.map((p) => <Pill key={p.period} label={label(p)} accessibilityLabel={P.choose(label(p))} disabled={busy} kind={p.period === 'yearly' ? 'main' : 'soft'} onPress={() => choose(p)} />)
      )}

      {/* What the stores require next to a subscription offer. */}
      <T style={{ fontSize: 15, lineHeight: 22, color: color.soft }}>{P.renews}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4 }}>
        <Pill label={s.auth.terms} kind="plain" accessibilityRole="link" onPress={() => Linking.openURL(LEGAL.terms)} />
        <Pill label={s.auth.privacy} kind="plain" accessibilityRole="link" onPress={() => Linking.openURL(LEGAL.privacy)} />
        <Pill
          label={P.restore}
          kind="plain"
          disabled={busy}
          onPress={async () => {
            const ok = await restore().catch(() => false);
            setMsg(ok ? P.restored : P.nothingToRestore);
            if (ok) setBought(true);
          }}
        />
      </View>
      {!bought && <Pill label={P.notNow} kind="soft" onPress={close} />}
    </ScrollView>
  );
}
