import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'

/** Plugin nativo in android/…/CutoutPlugin.java: lo stesso modello isnet_quint8, su tutti i core. */
interface CutoutPlugin {
  prepare(): Promise<void>
  run(o: { image: string }): Promise<{ mask: string; ms: number }>
  addListener(e: 'progress', f: (p: { value: number }) => void): Promise<PluginListenerHandle>
}
const Cutout = registerPlugin<CutoutPlugin>('Cutout')

/** Nell'app Android: la WebView non ha il multi-thread WebAssembly e il ritaglio lì impiegava circa un minuto. */
export const hasNativeCutout = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Cutout')

export function warmUpNative() {
  void Cutout.prepare().catch(() => {})
}

function blobToBase64(b: Blob) {
  return new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result).split(',')[1])
    r.onerror = () => rej(r.error)
    r.readAsDataURL(b)
  })
}

/**
 * Come removeBackground di img.ly: stessa misura del quadrato in ingresso, maschera nel canale alfa.
 * `onDownload` riceve la percentuale del primo download del modello (una volta sola).
 */
export async function removeBackgroundNative(square: Blob, onDownload: (percent: number) => void): Promise<Blob> {
  const bmp = await createImageBitmap(square)
  const size = bmp.width
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  // il trasparente del quadrato diventa nero, come lo vede il modello nella libreria
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, size, size)
  ctx.drawImage(bmp, 0, 0)
  const jpeg = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.95))

  const h = await Cutout.addListener('progress', (p) => onDownload(Math.round(p.value * 100)))
  let mask: string
  try {
    mask = (await Cutout.run({ image: await blobToBase64(jpeg) })).mask
  } finally {
    void h.remove()
  }

  // maschera 1024×1024 riportata alla misura della foto (bilineare), poi nel canale alfa
  const mBmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${mask}`)).blob())
  const m = document.createElement('canvas')
  m.width = m.height = size
  const mctx = m.getContext('2d', { willReadFrequently: true })!
  mctx.imageSmoothingEnabled = true
  mctx.drawImage(mBmp, 0, 0, size, size)
  mBmp.close()
  const alpha = mctx.getImageData(0, 0, size, size).data

  ctx.clearRect(0, 0, size, size)
  ctx.drawImage(bmp, 0, 0)
  bmp.close()
  const img = ctx.getImageData(0, 0, size, size)
  const d = img.data
  for (let i = 3; i < d.length; i += 4) d[i] = Math.min(d[i], alpha[i])
  ctx.putImageData(img, 0, 0)
  return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/png'))
}
