import { typeSection, type Section } from './db'
import { autoCorrectCanvas, canvasToBlob, cutOutRaw, loadPhoto, MAX_STORED, NO_ADJUST, scaledBlob, trimCanvas, warmUpCutout, type Adjust, type Stage } from './image'

/** Da chiamare quando si apre il foglio di aggiunta: carica ritaglio e riconoscimento mentre lei scatta. */
export function warmUp() {
  warmUpCutout()
  void import('./classify').then((m) => m.preload())
}

/** Riconoscimento del tipo, in sottofondo: la schermata di revisione non lo aspetta. */
export async function guessTypes(image: Blob, section: Section) {
  try {
    const { classify } = await import('./classify')
    const all = await timed('classify', () => classify(image))
    return all.filter((g) => g.type.section === typeSection(section)).map((g) => g.type.id)
  } catch (e) {
    console.error(e)
    return []
  }
}

/**
 * Foto → luce e colori sistemati → ritaglio. Il tipo di capo arriva dopo (`guesses`, una promessa).
 * (Anche usato per la wishlist.)
 */
/** Misura una fase (visibile nei test end-to-end e negli strumenti per sviluppatori). */
async function timed<T>(name: string, f: () => Promise<T>): Promise<T> {
  const t = performance.now()
  try {
    return await f()
  } finally {
    performance.measure(`fitout:${name}`, { start: t, end: performance.now() })
  }
}

/**
 * `onOriginal` arriva subito (in meno di mezzo secondo): la revisione si apre con la foto mentre il ritaglio lavora.
 */
export async function processPhoto(file: Blob, section: Section, onLabel: (s: string, percent?: number) => void, onOriginal?: (original: Blob) => void) {
  // luce e bilanciamento del bianco si correggono sulla foto intera: lo sfondo fa da riferimento,
  // così un capo scuro resta scuro (sul solo ritaglio non si capirebbe se è scuro o sottoesposto).
  // Una sola decodifica della foto (≤1280 px): da lì l'originale da salvare e la copia corretta per il ritaglio.
  const photo = await timed('decode', () => loadPhoto(file))
  const original = await timed('prepare', () => scaledBlob(photo, MAX_STORED, 'image/jpeg', 0.88))
  onOriginal?.(original)
  onLabel('Fixing light and color…')
  // un fotogramma per disegnare la foto prima del lavoro sincrono sui pixel
  // (con la pagina nascosta requestAnimationFrame non arriva: dopo 100 ms si va avanti comunque)
  await new Promise<void>((r) => {
    requestAnimationFrame(() => setTimeout(r, 0))
    setTimeout(r, 100)
  })
  // dopo l'originale: la correzione cambia il canvas sul posto
  await timed('autoCorrect', async () => autoCorrectCanvas(photo))
  const corrected = photo
  let cutout: Blob | null = null
  let full: { input: Blob; raw: Blob } | null = null
  try {
    const r = await timed('cutout', () => cutOutRaw(corrected, (s: Stage) => (s.kind === 'download' ? onLabel('Downloading the cutout model', s.percent) : onLabel('Cutting out…'))))
    cutout = await timed('trim', () => trimCanvas(r.canvas, undefined, true))
    // il PNG intero (per Refine) dopo il ritaglio finito
    full = { input: r.input, raw: await timed('rawEncode', () => canvasToBlob(r.canvas, 'image/png')) }
  } catch (e) {
    console.error(e)
  }
  const adjust: Adjust | null = cutout ? NO_ADJUST : null
  const guesses = guessTypes(cutout ?? original, section)
  return { original, cutout, adjusted: cutout, adjust, full, guesses }
}
