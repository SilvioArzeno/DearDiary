// First run, after sign-in: how to talk to it, permission for Claude, listening on open,
// and reminders. Each permission is explained here before the phone asks.
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pill, T } from '@/components/ui';
import { color, font, space } from '@/theme';
import { s } from '@/strings';
import { track } from '@/analytics';
import { setSettings } from '@/data/settings';
import { askNotificationPermission } from '@/notify';
import { auth, configured, setConsent } from '@/auth';

const O = s.onboarding;
type Step = 'how' | 'consent' | 'listen_on_open' | 'notifications' | 'done';

export default function Onboarding() {
  const insets = useSafeAreaInsets();
  // Decided once: accepting consent must not reshuffle the steps under her.
  const [steps] = useState<Step[]>(() =>
    configured && auth().session && !auth().consent ? ['how', 'consent', 'listen_on_open', 'notifications', 'done'] : ['how', 'listen_on_open', 'notifications', 'done'],
  );
  const [i, setI] = useState(0);
  const step = steps[i];

  useEffect(() => track('screen_viewed', { screen: 'onboarding' }), []);
  useEffect(() => {
    if (step === 'how') track('onboarding_step', { step: 'welcome', skipped: false });
  }, [step]);

  const next = (skipped = false) => {
    if (step !== 'how') track('onboarding_step', { step, skipped });
    setI((n) => Math.min(n + 1, steps.length - 1));
  };

  const finish = async () => {
    track('onboarding_step', { step: 'done', skipped: false });
    await setSettings({ onboarded: true });
    router.replace('/');
  };

  let title = '',
    body: string[] = [],
    actions: React.ReactNode = null;
  if (step === 'how') {
    title = O.howTitle;
    body = O.how;
    actions = <Pill label={O.next} onPress={() => next()} />;
  } else if (step === 'consent') {
    title = s.consent.title;
    body = s.consent.body;
    actions = (
      <>
        <Pill label={s.consent.accept} onPress={() => setConsent(true).then(() => next())} />
        <Pill label={s.consent.decline} kind="soft" onPress={() => setConsent(false).then(() => next(true))} />
      </>
    );
  } else if (step === 'listen_on_open') {
    title = O.listenTitle;
    body = [O.listenText];
    actions = (
      <>
        <Pill label={O.listenYes} onPress={() => setSettings({ listenOnOpen: true }).then(() => next())} />
        <Pill label={O.listenNo} kind="soft" onPress={() => setSettings({ listenOnOpen: false }).then(() => next(true))} />
      </>
    );
  } else if (step === 'notifications') {
    title = O.notifyTitle;
    body = [O.notifyText];
    actions = (
      <>
        <Pill
          label={O.notifyYes}
          onPress={async () => {
            await askNotificationPermission();
            await setSettings({ notificationsAsked: true });
            next();
          }}
        />
        <Pill label={O.skip} kind="soft" onPress={() => next(true)} />
      </>
    );
  } else {
    title = O.doneTitle;
    body = [O.doneText];
    actions = <Pill label={O.start} onPress={finish} />;
  }

  return (
    <ScrollView
      style={{ backgroundColor: color.background }}
      contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24, paddingHorizontal: space.side, gap: 16, maxWidth: 600, width: '100%', alignSelf: 'center' }}
    >
      <T style={{ fontFamily: font.semibold, fontSize: 15, color: color.soft }}>{O.step(i + 1, steps.length)}</T>
      <Text accessibilityRole="header" style={{ fontFamily: font.display, fontSize: 36, lineHeight: 44, color: color.ink }}>
        {title}
      </Text>
      {body.map((line) => (
        <T key={line} style={{ fontSize: 21, lineHeight: 30 }}>
          {line}
        </T>
      ))}
      <View style={{ flex: 1 }} />
      <View style={{ gap: 12 }}>{actions}</View>
    </ScrollView>
  );
}
