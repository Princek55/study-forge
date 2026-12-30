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
      iconColor: '#0284C7',
    },
  },
  android: {
    backgroundColor: '#F4F9FE',
    allowMixedContent: true,
  },
};

export default config;
