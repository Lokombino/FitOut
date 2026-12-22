import { typeSection, type Section } from './db'
import { autoCorrectPhoto, cutOut, NO_ADJUST, prepareOriginal, type Adjust, type Stage } from './image'

/**
 * Foto → ritaglio → luce e colori sistemati in automatico → riconoscimento del tipo.
 * (Anche usato per la wishlist.)
 */
export async function processPhoto(file: Blob, section: Section, onLabel: (s: string) => void) {
  const original = await prepareOriginal(file)
  // luce e bilanciamento del bianco si correggono sulla foto intera: lo sfondo fa da riferimento,
  // così un capo scuro resta scuro (sul solo ritaglio non si capirebbe se è scuro o sottoesposto)
  onLabel('Fixing light and color…')
  const corrected = await autoCorrectPhoto(file).catch(() => file)
  let cutout: Blob | null = null
  try {
    cutout = await cutOut(corrected, (s: Stage) => onLabel(s.kind === 'download' ? `${s.percent}%` : 'Cutting out…'))
  } catch (e) {
    console.error(e)
  }
  const adjust: Adjust | null = cutout ? NO_ADJUST : null
  const adjusted: Blob | null = cutout
  let guesses: string[] = []
  try {
    onLabel('Recognizing…')
    const { classify } = await import('./classify')
    const all = await classify(cutout ?? original, (p) => onLabel(`AI ${p}%`))
    guesses = all.filter((g) => g.type.section === typeSection(section)).map((g) => g.type.id)
  } catch (e) {
    console.error(e)
  }
  return { original, cutout, adjusted, adjust, guesses }
}

