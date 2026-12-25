import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.example.ringreader',
  appName: 'Ring Reader',
  webDir: 'dist',

  plugins: {
    CapacitorHttp: { enabled: true },
  },
};

export default config;
