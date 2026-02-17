import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.evaluation.app',
  appName: 'Evaluation App',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;

