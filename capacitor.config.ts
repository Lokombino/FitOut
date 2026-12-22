import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'app.fitout.wardrobe',
  appName: 'FitOut',
  webDir: 'dist',
  android: { backgroundColor: '#FDF0D5' },
  plugins: {
    LocalNotifications: { iconColor: '#C1121F' },
  },
}

export default config
