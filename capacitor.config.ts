const config = {
  appId: 'com.keepsake.weddinggallery',
  appName: 'Keepsake',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
  },
  ios: {
    contentInset: 'always',
    preferredContentMode: 'mobile',
    backgroundColor: '#FCFCFC',
  },
  android: {
    backgroundColor: '#FCFCFC',
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#FCFCFC',
      showSpinner: false,
    },
  },
};

export default config;
