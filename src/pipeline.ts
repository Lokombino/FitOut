import { typeSection, type Section } from './db'
import { autoCorrectPhoto, cutOutRaw, NO_ADJUST, prepareOriginal, trimTransparent, warmUpCutout, type Adjust, type Stage } from './image'

/** Da chiamare quando si apre il foglio di aggiunta: carica ritaglio e riconoscimento mentre lei scatta. */
export function warmUp() {
  warmUpCutout()
  void import('./classify').then((m) => m.preload())
}

/** Riconoscimento del tipo, in sottofondo: la schermata di revisione non lo aspetta. */
export async function guessTypes(image: Blob, section: Section) {
  try {
    const { classify } = await import('./classify')
    const all = await classify(image)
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
export async function processPhoto(file: Blob, section: Section, onLabel: (s: string) => void) {
  const original = await prepareOriginal(file)
  // luce e bilanciamento del bianco si correggono sulla foto intera: lo sfondo fa da riferimento,
  // così un capo scuro resta scuro (sul solo ritaglio non si capirebbe se è scuro o sottoesposto)
  onLabel('Fixing light and color…')
  const corrected = await autoCorrectPhoto(file).catch(() => file)
  let cutout: Blob | null = null
  let full: { input: Blob; raw: Blob } | null = null
  try {
    full = await cutOutRaw(corrected, (s: Stage) => onLabel(s.kind === 'download' ? `${s.percent}%` : 'Cutting out…'))
    cutout = await trimTransparent(full.raw)
  } catch (e) {
    console.error(e)
  }
  const adjust: Adjust | null = cutout ? NO_ADJUST : null
  const guesses = guessTypes(cutout ?? original, section)
  return { original, cutout, adjusted: cutout, adjust, full, guesses }
}
