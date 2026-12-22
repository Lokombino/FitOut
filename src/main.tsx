import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/fraunces/soft-italic.css'
import '@fontsource-variable/figtree'
import '@fontsource-variable/bricolage-grotesque/opsz.css'
import './index.css'
import { Capacitor } from '@capacitor/core'
import './back'
import { startTilt } from './tilt'
import App from './App.tsx'

startTilt()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// service worker solo sul web. Nell'app i file sono già nell'APK e il service worker,
// dopo un aggiornamento, continuava a servire la versione vecchia.
if ('serviceWorker' in navigator) {
  if (Capacitor.isNativePlatform()) {
    void navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister()))
  } else if (import.meta.env.PROD) {
    window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js'))
  }
}
