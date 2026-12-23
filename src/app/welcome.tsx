// Sign-in: Apple (iOS), Google, or email with a password and a 6-digit code.
// The only screen with text fields.
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Branch } from '@/components/Branch';
import { Btn, Pill, T } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { color, font, radius, space } from '@/theme';
import { LEGAL } from '@/config';
import { s } from '@/strings';
import { track } from '@/analytics';
import * as auth from '@/auth';

type Step = 'choose' | 'email' | 'code';

// Google needs its client ids; without them the button is not offered.
const GOOGLE =
  Platform.OS === 'ios' ? !!process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID : Platform.OS === 'android' ? !!process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID : false;

function Field({ label, ...p }: React.ComponentProps<typeof TextInput> & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <T style={{ fontFamily: font.medium, fontSize: 17 }}>{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={color.soft}
        {...p}
        style={[
          { minHeight: 56, borderRadius: radius.row, borderWidth: 2, borderColor: color.line, paddingHorizontal: 16, fontFamily: font.regular, fontSize: 20, color: color.ink },
          p.style,
        ]}
      />
    </View>
  );
}

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [step, setStep] = useState<Step>('choose');
  const [newAccount, setNewAccount] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [apple, setApple] = useState(false);

  useEffect(() => {
    track('screen_viewed', { screen: 'welcome' });
    if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setApple, () => {});
  }, []);

  const go = async (f: () => Promise<{ ok: boolean; error?: auth.AuthError; needsCode?: boolean }>) => {
    setBusy(true);
    setMsg('');
    const r = await f();
    setBusy(false);
    if (r.ok && r.needsCode) return setStep('code');
    if (!r.ok && r.error) setMsg(s.auth.errors[r.error]);
    // On success the auth state changes and the layout opens the agenda.
  };

  const submitEmail = () =>
    go(() => (newAccount ? auth.signUpWithEmail(email, password) : auth.signInWithEmail(email, password)) as never);

  const branchW = Math.min(width * 0.45, 230);
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: color.background }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24, paddingHorizontal: space.side, maxWidth: 560, width: '100%', alignSelf: 'center', gap: 18 }}
      >
        <View style={{ alignItems: 'flex-end', marginRight: -space.side }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Branch width={branchW} />
        </View>
        <Text accessibilityRole="header" style={{ fontFamily: font.display, fontSize: 44, lineHeight: 52, color: color.ink }}>
          {s.auth.welcomeTitle}
        </Text>

        {step === 'choose' && (
          <>
            <T style={{ fontSize: 21, lineHeight: 30, color: color.soft }}>{s.auth.welcomeText}</T>
            <View style={{ gap: 12, marginTop: 12 }}>
              {apple && (
                <AppleAuthentication.AppleAuthenticationButton
                  buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                  buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                  cornerRadius={radius.seg}
                  style={{ height: 56 }}
                  onPress={() => !busy && go(auth.signInWithApple)}
                />
              )}
              {GOOGLE && <Pill label={s.auth.google} kind="soft" disabled={busy} onPress={() => go(auth.signInWithGoogle)} />}
              <Pill label={s.auth.email} kind="soft" disabled={busy} onPress={() => setStep('email')} />
            </View>
          </>
        )}

        {step === 'email' && (
          <View style={{ gap: 16 }}>
            <Field label={s.auth.emailLabel} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" autoFocus />
            <View>
              <Field
                label={s.auth.passwordLabel}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!show}
                autoCapitalize="none"
                autoComplete={newAccount ? 'new-password' : 'current-password'}
                textContentType={newAccount ? 'newPassword' : 'password'}
                onSubmitEditing={submitEmail}
                style={{ paddingRight: 56 }}
              />
              <Btn accessibilityLabel={show ? s.auth.hidePassword : s.auth.showPassword} onPress={() => setShow(!show)} style={{ position: 'absolute', right: 6, bottom: 6 }}>
                <Icon name={show ? 'eyeOff' : 'eye'} size={24} color={color.soft} />
              </Btn>
            </View>
            <Pill label={busy ? s.auth.working : newAccount ? s.auth.signUp : s.auth.signIn} disabled={busy || !email || password.length < 6} onPress={submitEmail} />
            <Pill label={newAccount ? s.auth.haveAccount : s.auth.noAccount} kind="plain" onPress={() => setNewAccount(!newAccount)} />
            {!newAccount && (
              <Pill
                label={s.auth.forgot}
                kind="plain"
                disabled={busy || !email}
                onPress={async () => {
                  const r = await auth.resetPassword(email);
                  setMsg(r.ok ? s.auth.forgotSent : s.auth.errors[r.error]);
                }}
              />
            )}
            <Pill label={s.auth.back} kind="plain" onPress={() => (setStep('choose'), setMsg(''))} />
          </View>
        )}

        {step === 'code' && (
          <View style={{ gap: 16 }}>
            <T style={{ fontFamily: font.semibold, fontSize: 22, lineHeight: 30 }} accessibilityRole="header">
              {s.auth.codeTitle}
            </T>
            <T style={{ fontSize: 18, lineHeight: 26 }}>{s.auth.codeText(email.trim())}</T>
            <Field
              label={s.auth.codeLabel}
              value={code}
              onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              autoFocus
              style={{ fontSize: 30, letterSpacing: 8, textAlign: 'center' }}
            />
            <Pill label={busy ? s.auth.working : s.auth.confirm} disabled={busy || code.length !== 6} onPress={() => go(() => auth.verifyEmailCode(email, code))} />
            <Pill
              label={s.auth.resend}
              kind="plain"
              disabled={busy}
              onPress={async () => {
                const r = await auth.resendCode(email);
                setMsg(r.ok ? s.auth.resent : s.auth.errors[r.error]);
              }}
            />
            <Pill label={s.auth.back} kind="plain" onPress={() => (setStep('email'), setMsg(''))} />
          </View>
        )}

        {!!msg && (
          <T accessibilityLiveRegion="polite" accessibilityRole="alert" style={{ fontSize: 18, lineHeight: 26, color: color.hot }}>
            {msg}
          </T>
        )}

        <View style={{ flex: 1 }} />
        <T style={{ fontSize: 15, color: color.soft, textAlign: 'center' }}>{s.auth.legal}</T>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
          <Pill label={s.auth.terms} kind="plain" accessibilityRole="link" onPress={() => Linking.openURL(LEGAL.terms)} />
          <Pill label={s.auth.privacy} kind="plain" accessibilityRole="link" onPress={() => Linking.openURL(LEGAL.privacy)} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
