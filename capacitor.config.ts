import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.studyforge.app',
  appName: 'STUDYFORGE',
  webDir: 'dist',
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
    LocalNotifications: {
      iconColor: '#7C5CFC',
    },
  },
  android: {
    backgroundColor: '#0C0E14',
    allowMixedContent: true,
  },
};

export default config;
