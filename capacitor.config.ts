import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.shiguang.app',
  appName: '拾光',
  webDir: 'dist',
  backgroundColor: '#F3EFE7',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#F3EFE7',
    allowMixedContent: false,
    zoomEnabled: false,
    webContentsDebuggingEnabled: false,
    // 处理 Android 15+ 全面屏（edge-to-edge）安全区：注入 env(safe-area-inset-*) 供 CSS 使用
    insetsHandling: 'css',
    initialViewportFitValueHint: 'cover',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      backgroundColor: '#1F2B27',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
  },
};

export default config;
