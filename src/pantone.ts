import bundled from '../public/pantone.json'

export interface YearColor {
  year: number
  name: string
  code: string
  hex: string
  /** data dell'annuncio (AAAA-MM-GG): da quel giorno diventa il colore mostrato */
  announced: string
  mood: string
}

/**
 * Da dove leggere l'elenco aggiornato. Di default è il file pubblicato insieme all'app (public/pantone.json):
 * quando Pantone annuncia il nuovo colore basta aggiungere una riga lì e ripubblicare, l'app si aggiorna da sola.
 * Si può puntare a un file esterno (es. su GitHub) con VITE_PANTONE_URL, così non serve nemmeno ripubblicare.
 */
const REMOTE_URL: string = import.meta.env.VITE_PANTONE_URL ?? `${import.meta.env.BASE_URL}pantone.json`
const CACHE_KEY = 'fitout.pantone'

function merge(...lists: YearColor[][]) {
  const byYear = new Map<number, YearColor>()
  for (const list of lists) for (const c of list) byYear.set(c.year, c)
  return [...byYear.values()].sort((a, b) => b.year - a.year)
}

function cached(): YearColor[] {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '[]')
  } catch {
    return []
  }
}

/** Colori conosciuti subito (senza rete): quelli inclusi nell'app più l'ultimo elenco scaricato. */
export function knownColors() {
  return merge(bundled.colors, cached())
}

/** Scarica l'elenco più recente; se la rete non c'è restano quelli conosciuti. */
export async function refreshColors(): Promise<YearColor[]> {
  try {
    const res = await fetch(REMOTE_URL, { cache: 'no-cache' })
    if (!res.ok) throw new Error(String(res.status))
    const data = (await res.json()) as { colors: YearColor[] }
    if (Array.isArray(data.colors)) localStorage.setItem(CACHE_KEY, JSON.stringify(data.colors))
  } catch {
    /* offline: va bene così */
  }
  return knownColors()
}

/** Il colore dell'anno in vigore oggi: l'ultimo già annunciato. */
export function currentColor(list: YearColor[], today = new Date()) {
  const iso = today.toISOString().slice(0, 10)
  return list.find((c) => c.announced <= iso) ?? list[list.length - 1]
}
