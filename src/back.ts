import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'

/** Pannelli aperti, dall'ultimo: il tasto Indietro di Android (o Esc) chiude quello in cima. */
const stack: (() => void)[] = []

export function pushBack(close: () => void): () => void {
  stack.push(close)
  return () => {
    const i = stack.lastIndexOf(close)
    if (i >= 0) stack.splice(i, 1)
  }
}

function back(): boolean {
  const top = stack[stack.length - 1]
  if (!top) return false
  top()
  return true
}

if (Capacitor.isNativePlatform()) {
  // senza pannelli aperti l'app va in background invece di chiudersi: si ritrova com'era
  void App.addListener('backButton', () => {
    if (!back()) void App.minimizeApp()
  })
}
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && back()) e.preventDefault()
  })
}
