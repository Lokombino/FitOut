/**
 * Riconoscimento del tipo di capo con Marqo-FashionSigLIP, direttamente sul dispositivo.
 * Le impronte delle frasi sono già calcolate (src/label-embeddings.json, vedi scripts/embed-labels.mjs):
 * qui serve solo il modello visivo, scaricato la prima volta e poi tenuto in cache dal browser.
 */
import { Capacitor, registerPlugin } from '@capacitor/core'
import labelEmbeddings from './label-embeddings.json'
import { TYPES, type ClothingType } from './taxonomy'

/** Nell'app Android lo stesso modello gira nativo (ClassifyPlugin.java): ~1 s invece di 6-10 s nella WebView. */
interface ClassifyPlugin {
  prepare(): Promise<void>
  embed(o: { image: string }): Promise<{ embedding: number[]; ms: number }>
}
const Native = registerPlugin<ClassifyPlugin>('Classify')
const hasNative = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Classify')


const MODEL = 'Marqo/marqo-fashionSigLIP'

type Loaded = {
  processor: (img: unknown) => Promise<Record<string, unknown>>
  model: (inputs: Record<string, unknown>) => Promise<{ image_embeds: { normalize: () => { tolist: () => number[][] } } }>
  RawImage: { fromBlob: (b: Blob) => Promise<unknown> }
}

let loading: Promise<Loaded> | null = null

function load(onProgress?: (percent: number) => void) {
  loading ??= (async () => {
    const t = await import('@huggingface/transformers')
    t.env.allowLocalModels = false
    const progress_callback = (p: { status: string; progress?: number }) => {
      if (p.status === 'progress' && p.progress != null) onProgress?.(Math.round(p.progress))
    }
    const [processor, model] = await Promise.all([
      t.AutoProcessor.from_pretrained(MODEL, { progress_callback }),
      t.SiglipVisionModel.from_pretrained(MODEL, { dtype: 'q8', progress_callback }),
    ])
    return { processor, model, RawImage: t.RawImage } as unknown as Loaded
  })().catch((e) => {
    loading = null
    throw e
  })
  return loading
}

/** Carica il modello in anticipo (senza errori se manca la rete). */
export const preload = () => void (hasNative ? Native.prepare() : load()).catch(() => {})

/** Il capo su fondo bianco, stirato a 224×224 come fa SiglipImageProcessor. */
async function square224(blob: Blob) {
  const bmp = await createImageBitmap(blob)
  const c = document.createElement('canvas')
  c.width = c.height = 224
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 224, 224)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bmp, 0, 0, 224, 224)
  bmp.close()
  return c.toDataURL('image/png').split(',')[1]
}

function normalize(v: number[]) {
  const n = Math.hypot(...v) || 1
  return v.map((x) => x / n)
}

/** Il capo ritagliato su fondo bianco: il modello è abituato a foto prodotto così. */
async function onWhite(blob: Blob) {
  const bmp = await createImageBitmap(blob)
  const size = 448
  const scale = Math.min(1, size / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * scale)
  c.height = Math.round(bmp.height * scale)
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('canvas'))), 'image/jpeg', 0.92))
}

export interface Guess {
  type: ClothingType
  score: number
}

/** I tipi più probabili, dal migliore. */
export async function classify(blob: Blob, onProgress?: (percent: number) => void): Promise<Guess[]> {
  let v: number[] | null = null
  if (hasNative) {
    // se il nativo non va (es. niente rete al primo download) resta la strada di prima, nel browser
    v = await Native.embed({ image: await square224(blob) })
      .then((r) => normalize(r.embedding))
      .catch((e) => {
        console.warn('fitout: native classify', e)
        return null
      })
  }
  if (!v) {
    const { processor, model, RawImage } = await load(onProgress)
    const image = await RawImage.fromBlob(await onWhite(blob))
    const { image_embeds } = await model(await processor(image))
    v = image_embeds.normalize().tolist()[0]
  }
  const emb = labelEmbeddings as Record<string, number[]>
  return TYPES.filter((t) => emb[t.id])
    .map((type) => ({ type, score: emb[type.id].reduce((s, x, i) => s + x * v[i], 0) }))
    .sort((a, b) => b.score - a.score)
}
