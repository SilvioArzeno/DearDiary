import type { ExpoConfig } from 'expo/config';
import { APP } from './src/config.ts';
import { PERMISSIONS } from './src/permissions.ts';

// Google Sign-In on iOS needs the reversed iOS client id as a URL scheme. Without it the
// plugin is left out and the app offers Apple and email only on iOS.
const googleScheme = process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME;

const config: ExpoConfig = {
  name: APP.name,
  slug: APP.slug,
  version: APP.version,
  scheme: APP.scheme,
  orientation: 'default',
  icon: './assets/images/icon.png',
  userInterfaceStyle: 'light', // light theme only, even in dark mode
  ios: {
    bundleIdentifier: APP.bundleId,
    supportsTablet: true,
    usesAppleSignIn: true,
    config: { usesNonExemptEncryption: false },
  },
  android: {
    package: APP.bundleId,
    adaptiveIcon: {
      backgroundColor: '#ffffff',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    // Reminders at the exact minute. USE_EXACT_ALARM needs the Play Console declaration
    // (calendar app); SCHEDULE_EXACT_ALARM covers Android 12. See docs/STORE.md.
    permissions: ['android.permission.SCHEDULE_EXACT_ALARM', 'android.permission.USE_EXACT_ALARM'],
    blockedPermissions: ['android.permission.READ_MEDIA_IMAGES', 'android.permission.READ_MEDIA_VIDEO'],
  },
  web: { output: 'single', favicon: './assets/images/favicon.png' },
  plugins: [
    'expo-router',
    'expo-sqlite',
    'expo-localization',
    [
      'expo-speech-recognition',
      {
        microphonePermission: PERMISSIONS.microphone,
        speechRecognitionPermission: PERMISSIONS.speech,
        androidSpeechServicePackages: ['com.google.android.googlequicksearchbox', 'com.google.android.tts', 'com.google.android.as'],
      },
    ],
    // Local notifications only: no push entitlement.
    ['expo-notifications', { color: '#cf1759', enableRemoteNotifications: false }],
    // The plugin always writes the reminders text too; reminders are never requested.
    ['expo-calendar', { calendarPermission: PERMISSIONS.calendar, remindersPermission: PERMISSIONS.calendar }],
    'expo-task-manager',
    'expo-background-task',
    'expo-apple-authentication',
    'expo-secure-store',
    ...(googleScheme ? [['@react-native-google-signin/google-signin', { iosUrlScheme: googleScheme }] as [string, unknown]] : []),
    ['expo-splash-screen', { backgroundColor: '#ffffff', image: './assets/images/splash-icon.png', imageWidth: 120 }],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
};

export default config;
