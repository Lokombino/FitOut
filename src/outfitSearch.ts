/**
 * Ricerca avanzata tra gli outfit salvati: stile, colore, tipo di capo, testo libero.
 */
import { colorName } from './color'
import type { Category, Item, Outfit } from './db'
import { typeById } from './taxonomy'

export interface OutfitFilter {
  styles: string[]
  colors: string[]
  types: string[]
  text: string
}

export const NO_FILTER: OutfitFilter = { styles: [], colors: [], types: [], text: '' }

export const isEmpty = (f: OutfitFilter) => !f.styles.length && !f.colors.length && !f.types.length && !f.text.trim()

export function outfitItems(o: Pick<Outfit, 'picks' | 'jewels'>, itemsById: Map<string, Item>) {
  const ids = [...Object.values(o.picks), ...(o.jewels ?? [])].filter((x): x is string => !!x)
  return ids.map((id) => itemsById.get(id)).filter((x): x is Item => !!x)
}

/** Nome "famiglia" del colore principale: blu navy → navy, verde salvia → sage. */
export const colorOf = (it: Item) => (it.color ? colorName(it.color) : null)

/** Opzioni disponibili, con quanti outfit le hanno. */
export function facets(outfits: Outfit[], itemsById: Map<string, Item>) {
  const styles = new Map<string, number>()
  const colors = new Map<string, { n: number; hex: string }>()
  const types = new Map<string, number>()
  for (const o of outfits) {
    for (const t of o.tags ?? []) styles.set(t, (styles.get(t) ?? 0) + 1)
    const seenC = new Set<string>(), seenT = new Set<string>()
    for (const it of outfitItems(o, itemsById)) {
      const c = colorOf(it)
      if (c && !seenC.has(c)) {
        seenC.add(c)
        const e = colors.get(c) ?? { n: 0, hex: it.color! }
        e.n++
        colors.set(c, e)
      }
      if (it.type && !seenT.has(it.type)) {
        seenT.add(it.type)
        types.set(it.type, (types.get(it.type) ?? 0) + 1)
      }
    }
  }
  const byCount = <V,>(m: Map<string, V>, n: (v: V) => number) => [...m].sort((a, b) => n(b[1]) - n(a[1]))
  return {
    styles: byCount(styles, (v) => v),
    colors: byCount(colors, (v) => v.n),
    types: byCount(types, (v) => v),
  }
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** Stili: almeno uno (OR). Colori e tipi: tutti presenti (AND). Testo: in stili, colori, tipi, nomi, categorie. */
export function matches(o: Outfit, f: OutfitFilter, itemsById: Map<string, Item>, categories: Category[]) {
  const items = outfitItems(o, itemsById)
  const tags = o.tags ?? []
  if (f.styles.length && !f.styles.some((s) => tags.includes(s))) return false
  const colors = new Set(items.map(colorOf).filter(Boolean))
  if (!f.colors.every((c) => colors.has(c))) return false
  const types = new Set(items.map((i) => i.type).filter(Boolean))
  if (!f.types.every((t) => types.has(t))) return false
  const words = norm(f.text).split(/\s+/).filter(Boolean)
  if (words.length) {
    const cat = new Map(categories.map((c) => [c.id, c.name]))
    const hay = norm(
      [
        ...tags,
        ...items.flatMap((i) => [i.name, colorOf(i) ?? '', i.type ? typeById.get(i.type)?.label ?? '' : '', cat.get(i.categoryId) ?? '']),
      ].join(' '),
    )
    if (!words.every((w) => hay.includes(w))) return false
  }
  return true
}
