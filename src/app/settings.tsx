// Ajustes: voice, reminders, calendar, privacy and her account.
import { useEffect, useState } from 'react';
import { Linking, Platform, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Choice, Pill, T, Toggle } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { color, font, radius, space } from '@/theme';
import { APP, LEGAL } from '@/config';
import { s } from '@/strings';
import { track } from '@/analytics';
import { setSettings, useSettings } from '@/data/settings';
import { exportData } from '@/data/export';
import * as auth from '@/auth';
import { askExactAlarms, askNotificationPermission, exactAlarmsAllowed, notificationsAllowed, settingsChanged } from '@/notify';
import { askCalendarPermission, calendarTurnedOn, removeAppCalendar } from '@/calendar';
import { useFlag } from '@/analytics/posthog';
import { billingConfigured, manage, usePro } from '@/billing';

const S = s.settingsScreen;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 24 }}>
      <Text accessibilityRole="header" style={{ fontFamily: font.semibold, fontSize: 15, letterSpacing: 0.6, textTransform: 'uppercase', color: color.soft, marginBottom: 6 }}>
        {title}
      </Text>
      {children}
    </View>
  );
}

export default function Settings() {
  const insets = useSafeAreaInsets();
  const st = useSettings();
  const session = auth.useAuth((a) => a.session);
  const consent = auth.useAuth((a) => a.consent);
  const [notifOk, setNotifOk] = useState(true);
  const [exactOk, setExactOk] = useState(true);
  const [msg, setMsg] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const paywall = useFlag('paywall_enabled') && billingConfigured;
  const pro = usePro();

  useEffect(() => {
    track('screen_viewed', { screen: 'settings' });
    notificationsAllowed().then(setNotifOk, () => {});
    if (Platform.OS === 'android') exactAlarmsAllowed().then(setExactOk, () => {});
  }, []);

  const change = async (patch: Parameters<typeof setSettings>[0]) => {
    await setSettings(patch);
    settingsChanged();
  };

  const toggleCalendar = async (on: boolean) => {
    if (!on) {
      await setSettings({ calendar: false });
      await removeAppCalendar();
      return;
    }
    const ok = await askCalendarPermission();
    await setSettings({ calendar: ok, calendarAsked: true });
    if (ok) calendarTurnedOn();
    else setMsg(S.calendarDenied);
  };

  const doDelete = async () => {
    setBusy(true);
    const r = await auth.deleteAccount();
    setBusy(false);
    setConfirmDelete(false);
    setMsg(r.ok ? s.account.deleted : s.account.deleteFailed);
  };

  const who = session?.user.email || session?.user.user_metadata?.email || '';
  return (
    <ScrollView
      style={{ backgroundColor: color.background }}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 40, paddingHorizontal: space.side, maxWidth: 640, width: '100%', alignSelf: 'center' }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text accessibilityRole="header" style={{ fontFamily: font.display, fontSize: 36, lineHeight: 44, color: color.ink }}>
          {S.title}
        </Text>
        <Btn accessibilityLabel={S.close} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
          <Icon name="close" size={28} color={color.ink} />
        </Btn>
      </View>

      {!!msg && (
        <T accessibilityRole="alert" style={{ marginTop: 12, fontSize: 18, lineHeight: 26, color: color.hot }}>
          {msg}
        </T>
      )}

      <Section title={S.voice}>
        <Toggle label={S.readAloud} value={st.readAloud} onChange={(v) => setSettings({ readAloud: v })} />
        <Toggle label={S.listenOnOpen} value={st.listenOnOpen} onChange={(v) => setSettings({ listenOnOpen: v })} />
        {auth.configured && session && (
          <View style={{ paddingVertical: 12, borderTopWidth: 1, borderColor: color.line, gap: 10 }}>
            <T style={{ fontFamily: font.medium, fontSize: 17 }}>{consent ? s.account.consentOn : s.account.consentOff}</T>
            {consent ? (
              <Pill label={s.account.consentWithdraw} kind="soft" onPress={() => auth.setConsent(false)} />
            ) : (
              <Pill label={s.account.consentGive} kind="soft" onPress={() => router.push('/consent')} />
            )}
          </View>
        )}
      </Section>

      <Section title={S.reminders}>
        {!notifOk && (
          <View style={{ paddingVertical: 12, gap: 10 }}>
            <T style={{ fontSize: 17 }}>{S.notificationsOff}</T>
            <Pill
              label={S.notificationsTurnOn}
              kind="soft"
              onPress={async () => {
                const ok = await askNotificationPermission();
                await setSettings({ notificationsAsked: true });
                setNotifOk(ok);
                if (!ok) Linking.openSettings();
              }}
            />
          </View>
        )}
        {!exactOk && (
          <View style={{ paddingVertical: 12, gap: 10 }}>
            <T style={{ fontSize: 17 }}>{S.exactAlarmHint}</T>
            <Pill label={S.exactAlarmButton} kind="soft" onPress={async () => setExactOk(await askExactAlarms())} />
          </View>
        )}
        <Choice label={S.remindBefore} value={st.remindBefore} options={S.remindOptions} onChange={(v) => change({ remindBefore: v })} />
        <Choice label={S.morningSummary} value={st.morningSummary} options={S.morningOptions} onChange={(v) => change({ morningSummary: v })} />
        <Toggle label={S.hideOnLockScreen} value={st.hideOnLockScreen} onChange={(v) => change({ hideOnLockScreen: v })} />
        {Platform.OS !== 'web' && <Toggle label={S.calendar} hint={S.calendarHint} value={st.calendar} onChange={toggleCalendar} />}
      </Section>

      {paywall && session && (
        <Section title={s.paywall.plan}>
          <View style={{ gap: 10, paddingTop: 12, borderTopWidth: 1, borderColor: color.line }}>
            <T style={{ fontFamily: font.medium, fontSize: 17 }}>{pro ? s.paywall.planPro : s.paywall.planFree}</T>
            {pro ? <Pill label={s.paywall.manage} kind="soft" onPress={manage} /> : <Pill label={s.paywall.see} kind="soft" onPress={() => router.push('/paywall')} />}
          </View>
        </Section>
      )}

      <Section title={s.account.title}>
        <Toggle label={S.analytics} value={st.analytics} onChange={(v) => auth.setAnalyticsChoice(v)} />
        {auth.configured && session ? (
          <View style={{ gap: 10, paddingTop: 12, borderTopWidth: 1, borderColor: color.line }}>
            {!!who && <T style={{ fontSize: 17, color: color.soft }}>{s.account.signedInAs(who)}</T>}
            <Pill label={s.account.export} kind="soft" onPress={async () => (await exportData()) && setMsg(s.account.exportDone)} />
            <Pill label={s.account.signOut} kind="soft" onPress={() => auth.signOut()} />
            {!confirmDelete ? (
              <Pill label={s.account.delete} kind="plain" onPress={() => setConfirmDelete(true)} />
            ) : (
              <View style={{ gap: 12, padding: 18, borderRadius: radius.card, backgroundColor: color.tint }}>
                <T accessibilityRole="header" style={{ fontFamily: font.semibold, fontSize: 20, lineHeight: 28 }}>
                  {s.account.deleteTitle}
                </T>
                <T style={{ fontSize: 17, lineHeight: 25 }}>{s.account.deleteText}</T>
                <T style={{ fontSize: 17, lineHeight: 25 }}>{s.account.deleteSubscription}</T>
                <Pill label={busy ? s.auth.working : s.account.deleteYes} disabled={busy} onPress={doDelete} />
                <Pill label={s.account.deleteNo} kind="plain" onPress={() => setConfirmDelete(false)} />
              </View>
            )}
          </View>
        ) : (
          <View style={{ gap: 10, paddingTop: 12, borderTopWidth: 1, borderColor: color.line }}>
            <T style={{ fontSize: 17, color: color.soft }}>{s.account.localOnly}</T>
            <Pill label={s.account.export} kind="soft" onPress={async () => (await exportData()) && setMsg(s.account.exportDone)} />
          </View>
        )}
      </Section>

      <View style={{ marginTop: 28, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4 }}>
        <Pill label={s.auth.terms} kind="plain" accessibilityRole="link" onPress={() => Linking.openURL(LEGAL.terms)} />
        <Pill label={s.auth.privacy} kind="plain" accessibilityRole="link" onPress={() => Linking.openURL(LEGAL.privacy)} />
      </View>
      <T style={{ textAlign: 'center', color: color.soft, fontSize: 15 }}>{S.version(APP.version)}</T>
    </ScrollView>
  );
}
