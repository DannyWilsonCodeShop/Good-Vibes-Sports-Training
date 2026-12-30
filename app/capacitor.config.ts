import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.vybesports.app',
  appName: 'Starting Line',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
    backgroundColor: '#ffffff',
  },
  plugins: {
    // Route fetch() through native HTTP on iOS: no browser CORS for the API and Cognito.
    CapacitorHttp: { enabled: true },
    // The native splash stays up until src/Intro.tsx has drawn the same logo, then hides instantly
    // and the web intro animates the logo into place. Safety net: auto-hide after 4s if JS never loads.
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 4000,
      launchFadeOutDuration: 0,
      backgroundColor: '#ffffff',
      showSpinner: false,
    },
    LocalNotifications: {
      iconColor: '#0fa3a3',
    },
  },
};

export default config;
