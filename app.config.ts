import type { ExpoConfig } from 'expo/config';
import { APP } from './src/config.ts';
import { PERMISSIONS } from './src/permissions.ts';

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
  },
  android: {
    package: APP.bundleId,
    adaptiveIcon: {
      backgroundColor: '#ffffff',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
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
    ['expo-splash-screen', { backgroundColor: '#ffffff', image: './assets/images/splash-icon.png', imageWidth: 120 }],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
};

export default config;
