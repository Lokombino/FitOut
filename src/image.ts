/** Elaborazione foto: ridimensiona, ritaglia lo sfondo con l'AI (sul dispositivo), taglia i bordi vuoti. */
import { hasNativeCutout, nativeMask, warmUpNative } from './nativeCutout'

const MAX_INPUT = 1280 // lato massimo della foto passata all'AI (il modello lavora a 1024: di più rallenta senza migliorare)
export const MAX_STORED = 1000 // lato massimo dell'immagine salvata

/**
 * Canvas → Blob con codifica sincrona (toDataURL). Nella WebView Android toBlob è asincrono ma aspetta un momento
 * "libero" della pagina: a volte ~4 s per immagine (Redmi Note 13: 4069 ms contro 63 ms, a caso secondo cosa
 * sta disegnando la pagina). toDataURL codifica subito: 1000×1000 PNG costa ~100-200 ms, sempre.
 */
export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return Promise.resolve().then(() => dataUrlToBlob(canvas.toDataURL(type, quality)))
}

export function dataUrlToBlob(url: string) {
  const comma = url.indexOf(',')
  const type = url.slice(5, url.indexOf(';'))
  const bin = atob(url.slice(comma + 1))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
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
 * Rende netta la maschera dell'AI: sotto `lo` diventa trasparente (velature di fondo, es. il panno sotto le scarpe),
 * da `hi` in su piena (l'AI a volte lascia il capo semitrasparente: vestito "in trasparenza", leggings sbiaditi),
 * in mezzo una rampa lineare per il bordo morbido. Misurato sulle foto di prova: velature 8–31, capi 32–247.
 */
export function hardenAlpha(d: Uint8ClampedArray, lo = 24, hi = 128) {
  const lut = new Uint8ClampedArray(256)
  for (let v = 0; v < 256; v++) lut[v] = v <= lo ? 0 : v >= hi ? 255 : ((v - lo) * 255) / (hi - lo)
  for (let i = 3; i < d.length; i += 4) d[i] = lut[d[i]]
}

// tolleranza della bacchetta automatica, per canale: provata sulle foto di prova, 32 lasciava il panno accanto alle
// scarpe, 64 cominciava a mangiare i leggings bianchi
const WAND_TOL = 48

/**
 * Pulizia della maschera dopo l'AI: bacchetta magica dal fondo (toglie velature, riempie i buchi nel capo), poi maschera
 * netta. `d`: RGBA del ritaglio; `photo`: RGBA della foto della stessa misura, se in `d` i colori sotto il trasparente
 * non ci sono (il ritaglio della libreria nel browser). Modifica l'alfa di `d` sul posto.
 */
export function refineMask(d: Uint8ClampedArray, w: number, h: number, photo?: Uint8ClampedArray) {
  const t = performance.now()
  let buf = d
  if (photo) {
    buf = new Uint8ClampedArray(photo)
    for (let i = 3; i < d.length; i += 4) buf[i] = d[i]
  }
  wandBackground(buf, w, h)
  if (photo) for (let i = 3; i < d.length; i += 4) d[i] = buf[i]
  hardenAlpha(d)
  performance.measure('fitout:cutout.wand', { start: t, end: performance.now() })
}

/**
 * Bacchetta magica automatica, con l'algoritmo di alkasm/magicwand (MIT): come se lei toccasse il fondo lungo i bordi
 * della foto. Semi: i pixel del bordo che l'AI dà per fondo (alfa < 128). Riempimento a "intervallo fisso": ogni pixel
 * si confronta col colore del suo seme sul bordo (non col vicino), stessa tolleranza su R, G, B, 4 vicini. Così prende
 * solo ciò che ha il colore del fondo vero e toglie le velature che l'AI lasciava (il panno sotto le scarpe).
 * Non entra mai nei pixel di cui l'AI è sicura (alfa ≥ 200) né in `guard` pixel attorno: un capo dello stesso colore
 * del fondo (scarpe bianche sul bianco) resta intero, col suo bordo morbido.
 * `d`: RGBA con i colori della foto anche dove è trasparente. Modifica l'alfa sul posto; torna i pixel tolti.
 */
export function wandBackground(d: Uint8ClampedArray, w: number, h: number, tol = WAND_TOL, guard = 2) {
  const n = w * h
  // fascia protetta: pixel sicuri dilatati di `guard` (max separabile, righe poi colonne)
  const rows = new Uint8Array(n)
  for (let y = 0; y < h; y++) {
    const o = y * w
    let last = -1e9
    for (let x = 0; x < w; x++) { if (d[(o + x) * 4 + 3] >= 200) last = x; if (x - last <= guard) rows[o + x] = 1 }
    last = 1e9
    for (let x = w - 1; x >= 0; x--) { if (d[(o + x) * 4 + 3] >= 200) last = x; if (last - x <= guard) rows[o + x] = 1 }
  }
  const blocked = new Uint8Array(n)
  for (let x = 0; x < w; x++) {
    let last = -1e9
    for (let y = 0; y < h; y++) { if (rows[y * w + x]) last = y; if (y - last <= guard) blocked[y * w + x] = 1 }
    last = 1e9
    for (let y = h - 1; y >= 0; y--) { if (rows[y * w + x]) last = y; if (last - y <= guard) blocked[y * w + x] = 1 }
  }
  const seed = new Int32Array(n).fill(-1)
  const queue = new Int32Array(n)
  let head = 0, tail = 0
  const plant = (i: number) => {
    if (seed[i] >= 0 || blocked[i] || d[i * 4 + 3] >= 128) return
    seed[i] = i
    queue[tail++] = i
  }
  for (let x = 0; x < w; x++) { plant(x); plant((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { plant(y * w); plant(y * w + w - 1) }
  // colori del fondo vero (i semi sul bordo), in una griglia 32×32×32: servono per riconoscere i buchi "di fondo"
  const bgColor = new Uint8Array(32 * 32 * 32)
  for (let k = 0; k < tail; k++) {
    const q = queue[k] * 4
    bgColor[((d[q] >> 3) << 10) | ((d[q + 1] >> 3) << 5) | (d[q + 2] >> 3)] = 1
  }
  let removed = 0
  while (head < tail) {
    const i = queue[head++]
    const q = i * 4
    if (d[q + 3] > 0) { d[q + 3] = 0; removed++ }
    const s = seed[i] * 4
    const x = i % w
    for (let k = 0; k < 4; k++) {
      const j = k === 0 ? (x > 0 ? i - 1 : -1) : k === 1 ? (x < w - 1 ? i + 1 : -1) : k === 2 ? i - w : i + w
      if (j < 0 || j >= n || seed[j] >= 0 || blocked[j]) continue
      const p = j * 4
      if (Math.abs(d[p] - d[s]) > tol || Math.abs(d[p + 1] - d[s + 1]) > tol || Math.abs(d[p + 2] - d[s + 2]) > tol) continue
      seed[j] = seed[i]
      queue[tail++] = j
    }
  }
  const restored = fillHoles(d, w, h, seed, bgColor, tol)
  return { removed, restored }
}

/**
 * Buchi nel capo: zone che l'AI ha tolto (alfa < 128) ma chiuse dentro il capo, cioè che non toccano né il bordo
 * della foto né il fondo trovato dalla bacchetta (`reached`). Se hanno il colore del fondo (entro `tol` da un colore
 * dei semi) sono fondo vero (il dentro del manico di una borsa) e restano vuote; altrimenti sono pezzi di capo che
 * l'AI ha perso e tornano pieni. Un'ombra accanto al capo tocca il fondo, quindi non viene mai riempita.
 */
function fillHoles(d: Uint8ClampedArray, w: number, h: number, reached: Int32Array, bgColor: Uint8Array, tol: number) {
  const n = w * h
  // colori "di fondo" allargati della tolleranza (in celle da 8 livelli)
  const r = Math.ceil(tol / 8)
  const near = new Uint8Array(32 * 32 * 32)
  for (let c = 0; c < bgColor.length; c++) {
    if (!bgColor[c]) continue
    const R = c >> 10, G = (c >> 5) & 31, B = c & 31
    for (let a = Math.max(0, R - r); a <= Math.min(31, R + r); a++)
      for (let b = Math.max(0, G - r); b <= Math.min(31, G + r); b++)
        for (let e = Math.max(0, B - r); e <= Math.min(31, B + r); e++) near[(a << 10) | (b << 5) | e] = 1
  }
  const comp = new Int32Array(n).fill(-1)
  const stack = new Int32Array(n)
  const members: number[] = []
  let restored = 0
  for (let start = 0; start < n; start++) {
    if (comp[start] >= 0 || reached[start] >= 0 || d[start * 4 + 3] >= 128) continue
    let sp = 0, open = false, bgLike = 0
    members.length = 0
    stack[sp++] = start
    comp[start] = start
    while (sp > 0) {
      const i = stack[--sp]
      members.push(i)
      const x = i % w, y = (i - x) / w
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) open = true
      const q = i * 4
      if (near[((d[q] >> 3) << 10) | ((d[q + 1] >> 3) << 5) | (d[q + 2] >> 3)]) bgLike++
      for (let k = 0; k < 4; k++) {
        const j = k === 0 ? (x > 0 ? i - 1 : -1) : k === 1 ? (x < w - 1 ? i + 1 : -1) : k === 2 ? i - w : i + w
        if (j < 0 || j >= n || comp[j] >= 0) continue
        if (reached[j] >= 0) { open = true; continue }
        if (d[j * 4 + 3] >= 128) continue
        comp[j] = start
        stack[sp++] = j
      }
    }
    if (open || bgLike > members.length * 0.5) continue
    for (const i of members) d[i * 4 + 3] = 255
    restored += members.length
  }
  return restored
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
  const src = document.createElement('canvas')
  src.width = bmp.width
  src.height = bmp.height
  src.getContext('2d', { willReadFrequently: true })!.drawImage(bmp, 0, 0)
  bmp.close()
  return trimCanvas(src, maxStored, mainOnly)
}

/** Come trimTransparent, ma su un canvas già pronto (il ritaglio nativo): niente decodifica in più. */
export function trimCanvas(src: HTMLCanvasElement, maxStored = MAX_STORED, mainOnly = false) {
  const { width: w, height: h } = src
  const ctx = src.getContext('2d', { willReadFrequently: true })!
  let img = ctx.getImageData(0, 0, w, h)
  let from: HTMLCanvasElement = src
  if (mainOnly) {
    // su una copia: il canvas di partenza resta intero (serve a Refine)
    dropSmallPieces(img.data, w, h)
    from = document.createElement('canvas')
    from.width = w
    from.height = h
    from.getContext('2d')!.putImageData(img, 0, 0)
  }
  const data = img.data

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
  out.getContext('2d')!.drawImage(from, left, top, cw, ch, 0, 0, out.width, out.height)
  return canvasToBlob(out, 'image/png')
}

export type Stage =
  | { kind: 'download'; percent: number }
  | { kind: 'cutting' }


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
  c.getContext('2d', { willReadFrequently: true })!.drawImage(bmp, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h)
  bmp.close()
  return c
}

/**
 * Ritaglio a piena dimensione: `input` è la foto passata all'AI, `canvas` il ritaglio trasparente della stessa misura
 * (allineati pixel per pixel: servono all'editor Refine per ripristinare le parti tolte per errore).
 */
export async function cutOutRaw(file: Blob | HTMLCanvasElement, onStage: (s: Stage) => void, harden = true): Promise<{ input: Blob; canvas: HTMLCanvasElement }> {
  const mark = (name: string, t: number) => performance.measure(`fitout:cutout.${name}`, { start: t, end: performance.now() })
  if (hasNativeCutout) return cutOutNative(file, onStage, mark, harden)
  let t = performance.now()
  const input = file instanceof Blob ? await resize(file, MAX_INPUT, 'image/jpeg', 0.92) : await canvasToBlob(file, 'image/jpeg', 0.92)
  mark('resize', t)
  t = performance.now()
  const { square, box } = await squarePad(input)
  mark('squarePad', t)
  onStage({ kind: 'cutting' })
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
    const canvas = await unpad(out, box)
    if (harden) {
      const { width: w, height: h } = canvas
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!
      const img = ctx.getImageData(0, 0, w, h)
      const pc = document.createElement('canvas')
      pc.width = w
      pc.height = h
      const pctx = pc.getContext('2d', { willReadFrequently: true })!
      if (file instanceof Blob) {
        const pb = await createImageBitmap(input)
        pctx.drawImage(pb, 0, 0, w, h)
        pb.close()
      } else pctx.drawImage(file, 0, 0, w, h)
      refineMask(img.data, w, h, pctx.getImageData(0, 0, w, h).data)
      ctx.putImageData(img, 0, 0)
    }
    mark('unpad', t)
    return { input, canvas }
  } finally {
    onBgProgress = null
  }
}

/**
 * Il ritaglio nell'app Android, tutto su canvas: una sola decodifica della foto, il quadrato codificato una volta
 * per il plugin, la maschera applicata direttamente alla misura della foto (niente quadrato → PNG → di nuovo foto).
 * `canvas` è il ritaglio pronto per trimCanvas.
 */
async function cutOutNative(file: Blob | HTMLCanvasElement, onStage: (s: Stage) => void, mark: (name: string, t: number) => void, harden: boolean) {
  let t = performance.now()
  const photo = file instanceof Blob ? await loadPhoto(file) : file
  const { width: w, height: h } = photo
  const pctx = photo.getContext('2d', { willReadFrequently: true })!
  mark('resize', t)

  t = performance.now()
  // foto centrata in un quadrato nero: il modello lavora a 1024×1024 e così non la schiaccia
  const size = Math.max(w, h)
  const x = Math.floor((size - w) / 2), y = Math.floor((size - h) / 2)
  const sq = document.createElement('canvas')
  sq.width = sq.height = size
  const sctx = sq.getContext('2d')!
  sctx.fillStyle = '#000'
  sctx.fillRect(0, 0, size, size)
  sctx.drawImage(photo, x, y)
  const jpeg = sq.toDataURL('image/jpeg', 0.95)
  mark('squarePad', t)
  sq.width = sq.height = 0

  onStage({ kind: 'cutting' })
  t = performance.now()
  const mask = await nativeMask(jpeg.slice(jpeg.indexOf(',') + 1), (percent) =>
    onStage(percent < 100 ? { kind: 'download', percent } : { kind: 'cutting' }),
  )
  mark('model', t)

  t = performance.now()
  // la parte della maschera che copre la foto, riportata alla sua misura (bilineare), nel canale alfa
  const k = mask.width / size
  const m = document.createElement('canvas')
  m.width = w
  m.height = h
  const mctx = m.getContext('2d', { willReadFrequently: true })!
  mctx.imageSmoothingEnabled = true
  mctx.drawImage(mask, x * k, y * k, w * k, h * k, 0, 0, w, h)
  mask.close()
  const alpha = mctx.getImageData(0, 0, w, h).data
  const img = pctx.getImageData(0, 0, w, h)
  const input = canvasToBlob(photo, 'image/jpeg', 0.92)
  const d = img.data
  // il plugin mette la maschera nel canale alfa (la foto è opaca)
  for (let i = 3; i < d.length; i += 4) d[i] = alpha[i]
  if (harden) refineMask(d, w, h)
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  out.getContext('2d', { willReadFrequently: true })!.putImageData(img, 0, 0)
  mark('unpad', t)
  return { input: await input, canvas: out }
}

/** Ritaglia il capo dalla foto e taglia i bordi vuoti. `harden`: maschera netta (no per le persone: capelli). */
export async function cutOut(file: Blob | HTMLCanvasElement, onStage: (s: Stage) => void, maxStored = MAX_STORED, harden = true) {
  const { canvas } = await cutOutRaw(file, onStage, harden)
  return trimCanvas(canvas, maxStored, true)
}

const THUMB = 600 // lato massimo della miniatura: card e fasce occupano al massimo ~200 px CSS (×2.75 sul telefono)

/** Miniatura WebP (trasparenza compresa); dove la WebView non codifica WebP, PNG. */
export async function makeThumb(blob: Blob) {
  const bmp = await createImageBitmap(blob)
  const scale = Math.min(1, THUMB / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(bmp.width * scale))
  c.height = Math.max(1, Math.round(bmp.height * scale))
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return canvasToBlob(c, 'image/webp', 0.86)
}

/** L'immagine da mostrare in piccolo: la miniatura se c'è. */
export const thumbUrl = (it: { image: Blob; thumb?: Blob }) => blobUrl(it.thumb ?? it.image)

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

/** La foto decodificata una sola volta, orientata, al massimo `max` px di lato. */
export async function loadPhoto(blob: Blob, max = MAX_INPUT) {
  const bmp = await orientedBitmap(blob)
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(bmp.width * scale))
  c.height = Math.max(1, Math.round(bmp.height * scale))
  c.getContext('2d', { willReadFrequently: true })!.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return c
}

/** Una copia del canvas ridotta a `max` px, codificata. */
export function scaledBlob(src: HTMLCanvasElement, max: number, type: string, quality?: number) {
  const scale = Math.min(1, max / Math.max(src.width, src.height))
  if (scale === 1) return canvasToBlob(src, type, quality)
  const c = document.createElement('canvas')
  c.width = Math.round(src.width * scale)
  c.height = Math.round(src.height * scale)
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height)
  return canvasToBlob(c, type, quality)
}

/**
 * Correzione automatica di una foto intera, sul canvas (in place): bilanciamento del bianco "grey world" a metà
 * intensità + esposizione. Va fatta prima del ritaglio, con lo sfondo ancora presente.
 */
export function autoCorrectCanvas(c: HTMLCanvasElement) {
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  const img = ctx.getImageData(0, 0, c.width, c.height)
  const d = img.data
  let sr = 0, sg = 0, sb = 0, n = 0
  // istogramma della luminanza (a campione, un pixel su quattro) invece di ordinare un array
  const hist = new Uint32Array(256)
  for (let i = 0; i < d.length; i += 16) {
    sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++
    hist[Math.min(255, Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]))]++
  }
  const avg = (sr + sg + sb) / (3 * n)
  // bilanciamento del bianco a metà intensità, con limiti stretti
  const gain = (m: number) => Math.min(1.15, Math.max(0.88, 1 + (avg / (m / n) - 1) * 0.5))
  let acc = 0, hiBin = 255
  const target = Math.ceil(n * 0.995)
  for (let b = 0; b < 256; b++) {
    acc += hist[b]
    if (acc >= target) { hiBin = b; break }
  }
  const hi = hiBin / 255
  const exp = Math.min(1.2, Math.max(0.92, 0.97 / Math.max(hi, 0.05)))
  // le alte luci si avvicinano al bianco dolcemente, senza bruciarsi
  const knee = (x: number) => (x <= 0.82 ? x : 0.82 + 0.18 * (1 - Math.exp(-(x - 0.82) / 0.18)))
  // una tabella di 256 valori per canale: stessa curva, senza Math.exp per ogni pixel
  const lut = (g: number) => {
    const t = new Uint8ClampedArray(256)
    for (let v = 0; v < 256; v++) t[v] = knee((v / 255) * g * exp) * 255
    return t
  }
  const lr = lut(gain(sr)), lg = lut(gain(sg)), lb = lut(gain(sb))
  for (let i = 0; i < d.length; i += 4) {
    d[i] = lr[d[i]]
    d[i + 1] = lg[d[i + 1]]
    d[i + 2] = lb[d[i + 2]]
  }
  ctx.putImageData(img, 0, 0)
}
