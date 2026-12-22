/** Elaborazione foto: ridimensiona, ritaglia lo sfondo con l'AI (sul dispositivo), taglia i bordi vuoti. */
import { hasNativeCutout, removeBackgroundNative, warmUpNative } from './nativeCutout'

const MAX_INPUT = 1280 // lato massimo della foto passata all'AI (il modello lavora a 1024: di più rallenta senza migliorare)
const MAX_STORED = 1000 // lato massimo dell'immagine salvata

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Conversione immagine fallita'))), type, quality),
  )
}

/**
 * Foto con l'orientamento giusto (EXIF). Le WebView più vecchie (es. Android 13 non aggiornato) non conoscono
 * 'from-image' e rifiutano l'opzione: lì l'orientamento EXIF lo applicano già da sole.
 */
export async function orientedBitmap(blob: Blob) {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' })
  } catch (e) {
    if (!(e instanceof TypeError)) throw e
    return createImageBitmap(blob)
  }
}

async function resize(blob: Blob, max: number, type: string, quality?: number) {
  const bmp = await orientedBitmap(blob)
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  return canvasToBlob(canvas, type, quality)
}

/**
 * Tiene solo i pezzi grandi del ritaglio: il capo, o le due scarpe di un paio. Via i pezzetti staccati
 * che il modello lascia (braccialetti, cuffiette, l'angolo di un altro vestito). Modifica `data` sul posto.
 * Lavora su una griglia di circa 256 celle per lato: costa pochi millisecondi anche a 1280 px.
 */
export function dropSmallPieces(data: Uint8ClampedArray, w: number, h: number, minShare = 0.08) {
  const s = Math.max(1, Math.ceil(Math.max(w, h) / 256))
  const gw = Math.ceil(w / s)
  const gh = Math.ceil(h / s)
  const solid = new Uint8Array(gw * gh)
  for (let y = 0; y < h; y++) {
    const row = ((y / s) | 0) * gw
    for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 40) solid[row + ((x / s) | 0)] = 1
  }
  // componenti connesse (8 vicini) e la loro area
  const label = new Int32Array(gw * gh)
  const areas: number[] = [0]
  const stack: number[] = []
  for (let i = 0; i < solid.length; i++) {
    if (!solid[i] || label[i]) continue
    const id = areas.length
    let area = 0
    label[i] = id
    stack.push(i)
    while (stack.length) {
      const c = stack.pop()!
      area++
      const cx = c % gw
      const cy = (c / gw) | 0
      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy
        if (ny < 0 || ny >= gh) continue
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx
          if (nx < 0 || nx >= gw) continue
          const n = ny * gw + nx
          if (solid[n] && !label[n]) {
            label[n] = id
            stack.push(n)
          }
        }
      }
    }
    areas.push(area)
  }
  if (areas.length <= 2) return // un pezzo solo (o nessuno): niente da togliere
  const max = Math.max(...areas)
  const kept = areas.map((a) => a >= max * minShare)
  if (kept.every((k, i) => i === 0 || k)) return
  // le celle vicine a un pezzo tenuto restano (bordi sfumati); il resto diventa trasparente
  const keep = new Uint8Array(gw * gh)
  for (let i = 0; i < label.length; i++) {
    if (!kept[label[i]] || !label[i]) continue
    const cx = i % gw
    const cy = (i / gw) | 0
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx
        const ny = cy + dy
        if (nx >= 0 && nx < gw && ny >= 0 && ny < gh) keep[ny * gw + nx] = 1
      }
  }
  for (let y = 0; y < h; y++) {
    const row = ((y / s) | 0) * gw
    for (let x = 0; x < w; x++) if (!keep[row + ((x / s) | 0)]) data[(y * w + x) * 4 + 3] = 0
  }
}

/**
 * Taglia i bordi trasparenti, così il capo è centrato e occupa tutta la fascia.
 * `mainOnly`: toglie prima i pezzetti staccati (non dopo Refine: lì ha deciso lei cosa tenere).
 */
export async function trimTransparent(blob: Blob, maxStored = MAX_STORED, mainOnly = false) {
  const bmp = await createImageBitmap(blob)
  const { width: w, height: h } = bmp
  const src = document.createElement('canvas')
  src.width = w
  src.height = h
  const ctx = src.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bmp, 0, 0)
  bmp.close()
  const img = ctx.getImageData(0, 0, w, h)
  const data = img.data
  if (mainOnly) {
    dropSmallPieces(data, w, h)
    ctx.putImageData(img, 0, 0)
  }

  let top = h, left = w, right = -1, bottom = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 16) {
        if (x < left) left = x
        if (x > right) right = x
        if (y < top) top = y
        if (y > bottom) bottom = y
      }
    }
  }
  if (right < 0) throw new Error('Non ho trovato nessun capo nella foto')

  const pad = Math.round(Math.max(right - left, bottom - top) * 0.02)
  left = Math.max(0, left - pad)
  top = Math.max(0, top - pad)
  right = Math.min(w - 1, right + pad)
  bottom = Math.min(h - 1, bottom + pad)

  const cw = right - left + 1
  const ch = bottom - top + 1
  const scale = Math.min(1, maxStored / Math.max(cw, ch))
  const out = document.createElement('canvas')
  out.width = Math.round(cw * scale)
  out.height = Math.round(ch * scale)
  out.getContext('2d')!.drawImage(src, left, top, cw, ch, 0, 0, out.width, out.height)
  return canvasToBlob(out, 'image/png')
}

export type Stage =
  | { kind: 'download'; percent: number }
  | { kind: 'cutting' }

/** Foto originale ridimensionata, pronta da salvare se il ritaglio non va bene. */
export function prepareOriginal(file: Blob) {
  return resize(file, MAX_STORED, 'image/jpeg', 0.88)
}

// Impostazioni del ritaglio, prese da Libre-Closet (github.com/lazztech/Libre-Closet): modello ISNet quantizzato
// (più veloce), foto centrata in un quadrato, modello precaricato. Niente Web Worker né WebGPU: nella build
// fallivano e un errore di onnxruntime resta in memoria fino al riavvio. La velocità arriva dal multi-thread
// (l'app Android rende la pagina "cross-origin isolated", vedi MainActivity.java).
const BG_CONFIG = {
  model: 'isnet_quint8' as const,
  device: 'cpu' as const,
  output: { format: 'image/png' as const },
}

type Progress = (key: string, current: number, total: number) => void
let onBgProgress: Progress | null = null
// callback stabile: la libreria tiene in memoria la sessione in base alla configurazione
const progress: Progress = (k, c, t) => onBgProgress?.(k, c, t)

/** Carica in anticipo il modello di ritaglio, così il primo scatto non aspetta. */
export function warmUpCutout() {
  if (hasNativeCutout) return warmUpNative()
  void import('@imgly/background-removal').then((m) => m.preload({ ...BG_CONFIG, progress })).catch(() => {})
}

/**
 * La foto centrata in un quadrato trasparente: il modello lavora a 1024×1024 e così non la schiaccia
 * (una foto verticale stirata in un quadrato dà bordi peggiori).
 */
async function squarePad(blob: Blob) {
  const bmp = await createImageBitmap(blob)
  const size = Math.max(bmp.width, bmp.height)
  const c = document.createElement('canvas')
  c.width = c.height = size
  const x = Math.floor((size - bmp.width) / 2), y = Math.floor((size - bmp.height) / 2)
  c.getContext('2d')!.drawImage(bmp, x, y)
  const box = { x, y, w: bmp.width, h: bmp.height }
  bmp.close()
  return { square: await canvasToBlob(c, 'image/png'), box }
}

/** Riporta il risultato quadrato alla misura della foto, allineato pixel per pixel. */
async function unpad(blob: Blob, box: { x: number; y: number; w: number; h: number }) {
  const bmp = await createImageBitmap(blob)
  const c = document.createElement('canvas')
  c.width = box.w
  c.height = box.h
  c.getContext('2d')!.drawImage(bmp, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h)
  bmp.close()
  return canvasToBlob(c, 'image/png')
}

/**
 * Ritaglio a piena dimensione: `input` è la foto passata all'AI, `raw` il PNG trasparente della stessa misura
 * (allineati pixel per pixel: servono all'editor Refine per ripristinare le parti tolte per errore).
 */
export async function cutOutRaw(file: Blob, onStage: (s: Stage) => void) {
  const mark = (name: string, t: number) => performance.measure(`fitout:cutout.${name}`, { start: t, end: performance.now() })
  let t = performance.now()
  const input = await resize(file, MAX_INPUT, 'image/jpeg', 0.92)
  mark('resize', t)
  t = performance.now()
  const { square, box } = await squarePad(input)
  mark('squarePad', t)
  onStage({ kind: 'cutting' })
  if (hasNativeCutout) {
    t = performance.now()
    const out = await removeBackgroundNative(square, (percent) =>
      onStage(percent < 100 ? { kind: 'download', percent } : { kind: 'cutting' }),
    )
    mark('model', t)
    t = performance.now()
    const raw = await unpad(out, box)
    mark('unpad', t)
    return { input, raw }
  }
  const { removeBackground } = await import('@imgly/background-removal')
  onBgProgress = (key, current, total) => {
    if (key.startsWith('fetch') && total > 0 && current < total) onStage({ kind: 'download', percent: Math.round((current / total) * 100) })
    else if (key.startsWith('compute')) onStage({ kind: 'cutting' })
  }
  try {
    t = performance.now()
    const out = await removeBackground(square, { ...BG_CONFIG, progress })
    mark('model', t)
    t = performance.now()
    const raw = await unpad(out, box)
    mark('unpad', t)
    return { input, raw }
  } finally {
    onBgProgress = null
  }
}

/** Ritaglia il capo dalla foto e taglia i bordi vuoti. */
export async function cutOut(file: Blob, onStage: (s: Stage) => void, maxStored = MAX_STORED) {
  const { raw } = await cutOutRaw(file, onStage)
  return trimTransparent(raw, maxStored, true)
}

const urls = new WeakMap<Blob, string>()

/** URL stabile per un Blob (creato una volta sola per Blob). */
export function blobUrl(blob: Blob) {
  let u = urls.get(blob)
  if (!u) {
    u = URL.createObjectURL(blob)
    urls.set(blob, u)
  }
  return u
}

// ---------- regolazioni ----------

/** Valori da -1 a 1; 0 = invariato. */
export interface Adjust {
  light: number
  contrast: number
  saturation: number
  warmth: number
}

export const NO_ADJUST: Adjust = { light: 0, contrast: 0, saturation: 0, warmth: 0 }

export const isNeutralAdjust = (a: Adjust) => Object.values(a).every((v) => Math.abs(v) < 0.005)

async function toCanvas(blob: Blob, max?: number) {
  const bmp = await createImageBitmap(blob)
  const scale = max ? Math.min(1, max / Math.max(bmp.width, bmp.height)) : 1
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(bmp.width * scale))
  c.height = Math.max(1, Math.round(bmp.height * scale))
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return { c, ctx }
}

/** Applica le regolazioni ai pixel (i pixel trasparenti restano tali). */
export function adjustPixels(d: Uint8ClampedArray, a: Adjust) {
  const exposure = 1 + a.light * 0.6
  const contrast = 1 + a.contrast * 0.8
  const sat = 1 + a.saturation
  const warm = a.warmth * 0.09
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue
    let r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255
    r *= exposure; g *= exposure; b *= exposure
    r = (r - 0.5) * contrast + 0.5
    g = (g - 0.5) * contrast + 0.5
    b = (b - 0.5) * contrast + 0.5
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
    r = l + (r - l) * sat
    g = l + (g - l) * sat
    b = l + (b - l) * sat
    r += warm
    b -= warm
    d[i] = r * 255
    d[i + 1] = g * 255
    d[i + 2] = b * 255
  }
}

/** Immagine regolata. Con `max` produce un'anteprima piccola e veloce. */
export async function applyAdjust(blob: Blob, a: Adjust, max?: number) {
  const { c, ctx } = await toCanvas(blob, max)
  const img = ctx.getImageData(0, 0, c.width, c.height)
  adjustPixels(img.data, a)
  ctx.putImageData(img, 0, 0)
  return canvasToBlob(c, 'image/png')
}

function percentile(sorted: number[], p: number) {
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0
}

/** Regolazione automatica per un capo: corregge solo esposizione e contrasto, non tocca i colori. */
export async function autoAdjust(blob: Blob): Promise<Adjust> {
  const { c, ctx } = await toCanvas(blob, 200)
  const d = ctx.getImageData(0, 0, c.width, c.height).data
  const lum: number[] = []
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] > 200) lum.push((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255)
  }
  if (!lum.length) return NO_ADJUST
  lum.sort((x, y) => x - y)
  const lo = percentile(lum, 0.02)
  const hi = percentile(lum, 0.98)
  // schiarisce solo se la foto è davvero buia, e poco: un capo scuro deve restare scuro
  const gain = hi < 0.55 ? Math.min(1.25, 0.7 / Math.max(hi, 0.05)) : 1
  const spread = hi - lo
  return {
    light: (gain - 1) / 0.6,
    contrast: spread < 0.4 ? Math.min(0.25, (0.4 - spread) * 0.8) : 0,
    saturation: 0.05,
    warmth: 0,
  }
}

/**
 * Correzione automatica di una foto intera (per il Runway): bilanciamento del bianco
 * "grey world" a metà intensità + esposizione. Va fatta prima del ritaglio, con lo sfondo ancora presente.
 */
export async function autoCorrectPhoto(blob: Blob, max = MAX_INPUT) {
  const { c, ctx } = await toCanvas(blob, max)
  const img = ctx.getImageData(0, 0, c.width, c.height)
  const d = img.data
  let sr = 0, sg = 0, sb = 0, n = 0
  const lum: number[] = []
  for (let i = 0; i < d.length; i += 16) {
    sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++
    lum.push((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255)
  }
  const avg = (sr + sg + sb) / (3 * n)
  // bilanciamento del bianco a metà intensità, con limiti stretti
  const gain = (m: number) => Math.min(1.15, Math.max(0.88, 1 + (avg / (m / n) - 1) * 0.5))
  const gr = gain(sr), gg = gain(sg), gb = gain(sb)
  lum.sort((x, y) => x - y)
  const hi = percentile(lum, 0.995)
  const exp = Math.min(1.2, Math.max(0.92, 0.97 / Math.max(hi, 0.05)))
  // le alte luci si avvicinano al bianco dolcemente, senza bruciarsi
  const knee = (x: number) => (x <= 0.82 ? x : 0.82 + 0.18 * (1 - Math.exp(-(x - 0.82) / 0.18)))
  for (let i = 0; i < d.length; i += 4) {
    d[i] = knee((d[i] / 255) * gr * exp) * 255
    d[i + 1] = knee((d[i + 1] / 255) * gg * exp) * 255
    d[i + 2] = knee((d[i + 2] / 255) * gb * exp) * 255
  }
  ctx.putImageData(img, 0, 0)
  return canvasToBlob(c, 'image/jpeg', 0.92)
}
