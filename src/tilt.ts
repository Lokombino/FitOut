/**
 * Parallasse: inclinando il telefono, gli strati delle illustrazioni si spostano un poco (--tilt-x / --tilt-y, da −1 a 1).
 * Niente movimento se il sistema chiede meno animazioni.
 */
export function startTilt() {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const root = document.documentElement.style
  let frame = 0
  let x = 0
  let y = 0
  let base: number | null = null
  window.addEventListener('deviceorientation', (e) => {
    if (e.gamma == null || e.beta == null) return
    base ??= e.beta // come tiene il telefono di solito
    x = Math.max(-1, Math.min(1, e.gamma / 25))
    y = Math.max(-1, Math.min(1, (e.beta - base) / 25))
    if (!frame) {
      frame = requestAnimationFrame(() => {
        frame = 0
        root.setProperty('--tilt-x', x.toFixed(3))
        root.setProperty('--tilt-y', y.toFixed(3))
      })
    }
  })
}
