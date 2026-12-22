import { dataUrlToBlob } from './image'
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'

/** Plugin nativo in android/…/CutoutPlugin.java: lo stesso modello isnet_quint8, su tutti i core. */
interface CutoutPlugin {
  prepare(): Promise<void>
  run(o: { image: string }): Promise<{ mask: string; ms: number; sessionMs?: number; preMs?: number; postMs?: number }>
  addListener(e: 'progress', f: (p: { value: number }) => void): Promise<PluginListenerHandle>
}
const Cutout = registerPlugin<CutoutPlugin>('Cutout')

/** Nell'app Android: la WebView non ha il multi-thread WebAssembly e il ritaglio lì impiegava circa un minuto. */
export const hasNativeCutout = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Cutout')

export function warmUpNative() {
  void Cutout.prepare().catch(() => {})
}

/**
 * Il modello sulla foto: `jpeg` è il quadrato (base64, fondo nero come lo vede la libreria img.ly).
 * Torna la maschera 1024×1024 decodificata. `onDownload` riceve la percentuale del primo download del modello.
 */
export async function nativeMask(jpeg: string, onDownload: (percent: number) => void): Promise<ImageBitmap> {
  const h = await Cutout.addListener('progress', (p) => onDownload(Math.round(p.value * 100)))
  let mask: string
  const t = performance.now()
  try {
    const r = await Cutout.run({ image: jpeg })
    mask = r.mask
    // tempi misurati dentro il plugin Java
    const now = performance.now()
    for (const [k, v] of [['infer', r.ms], ['session', r.sessionMs], ['javaPre', r.preMs], ['javaPost', r.postMs]] as const)
      if (v != null) performance.measure(`fitout:native.${k}`, { start: now - v, end: now })
  } finally {
    void h.remove()
  }
  performance.measure('fitout:native.call', { start: t, end: performance.now() })
  return createImageBitmap(dataUrlToBlob(`data:image/png;base64,${mask}`))
}
