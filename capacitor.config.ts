import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'app.fitout.wardrobe',
  appName: 'FitOut',
  webDir: 'dist',
  android: {
    // blu come lo splash e le ante della schermata di apertura
    backgroundColor: '#0E4A4F',
    // ispezione via USB solo nelle build locali di prova (FITOUT_WEBVIEW_DEBUG=1), mai nelle release della CI
    webContentsDebuggingEnabled: process.env.FITOUT_WEBVIEW_DEBUG === '1',
  },
  plugins: {
    LocalNotifications: { iconColor: '#D2422F' },
  },
}

export default config
