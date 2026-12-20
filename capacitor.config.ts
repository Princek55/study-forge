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
      iconColor: '#7657D9',
    },
  },
  android: {
    backgroundColor: '#0B0D14',
    allowMixedContent: true,
  },
};

export default config;
