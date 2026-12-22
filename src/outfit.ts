/**
 * Generatore di outfit che segue delle regole:
 * - neutri e tono su tono stanno sempre bene
 * - al massimo due colori "veri" (non neutri) per outfit
 * - un colore opposto (complementare) solo come dettaglio: scarpe, borsa, accessori. Mai su pantaloni o abito.
 * - il meteo sceglie i tipi: maglioni e capispalla col freddo, niente sandali con la pioggia, leggero col caldo
 * In modalità palette i capi vengono scelti vicini ai colori della palette.
 */
import { colorDistance, hexToLch, metalFor, neutralKind } from './color'
import type { Category, Item } from './db'
import type { DayWeather } from './weather'
import { alertsFor } from './weather'

export type Role = 'dress' | 'top' | 'bottom' | 'outer' | 'bag' | 'shoes' | 'extra'

export function roleOf(c: Category, index: number): Role {
  const n = c.name.toLowerCase()
  if (/abit|vestit|tuta|dress|jumpsuit/.test(n)) return 'dress'
  if (/scarp|stival|sandal|sneaker|shoe|boot|heel|flat|loafer/.test(n)) return 'shoes'
  if (/giacc|cappott|giubb|blazer|piumin|cardigan|capispalla|jacket|coat|outer|puffer/.test(n)) return 'outer'
  if (/bors|zain|pochette|bag|backpack|clutch/.test(n)) return 'bag'
  if (/sopra|maglie|top|camic|felp|t-shirt|shirt|sweater|hoodie|bra/.test(n)) return 'top'
  if (/sotto|pantal|jeans|gonn|short|bottom|trouser|pant|skirt|legging/.test(n)) return 'bottom'
  return index === 0 ? 'top' : index === 1 ? 'bottom' : 'extra'
}

/** Ruoli "piccoli": qui un colore acceso è un dettaglio. */
const DETAIL: Role[] = ['shoes', 'bag', 'extra']
/** Ruoli "grandi": qui un colore opposto sarebbe troppo. */
const BIG: Role[] = ['bottom', 'dress', 'outer']

export type Picks = Record<string, string | null>

interface Slot {
  cat: Category
  role: Role
  items: Item[]
}

const hueGap = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

/** Quanto due capi stanno bene insieme (alto = meglio). */
function pairScore(a: { item: Item; role: Role }, b: { item: Item; role: Role }) {
  const ca = a.item.color, cb = b.item.color
  if (!ca || !cb) return 0
  if (neutralKind(ca) || neutralKind(cb)) return 2
  const la = hexToLch(ca), lb = hexToLch(cb)
  const gap = hueGap(la.h, lb.h)
  if (gap < 25) return Math.abs(la.L - lb.L) > 0.12 ? 2.5 : 1.5 // tono su tono (meglio se con contrasto di luce)
  if (gap < 60) return 1 // analoghi
  if (gap > 140) {
    // opposti: bene solo se uno dei due è un dettaglio
    const detail = DETAIL.includes(a.role) || DETAIL.includes(b.role)
    const big = BIG.includes(a.role) || BIG.includes(b.role)
    if (detail && !(BIG.includes(a.role) && BIG.includes(b.role))) return 1.5
    return big ? -4 : -2
  }
  return -1.5 // né vicini né opposti: rischiano di litigare
}

/** Preferenze di tipo in base al meteo. */
function weatherScore(item: Item, day?: DayWeather) {
  if (!day || !item.type) return 0
  const a = alertsFor(day)
  const t = item.type
  let s = 0
  const cold = day.tmax <= 12
  const hot = day.tmax >= 26
  if (cold && ['maglione', 'cardigan', 'felpa', 'cappotto', 'piumino', 'stivali', 'jeans', 'pantaloni', 'sciarpa'].includes(t)) s += 1.5
  if (cold && ['top', 'shorts', 'sandali', 'ballerine'].includes(t)) s -= 3
  if (hot && ['tshirt', 'top', 'shorts', 'gonna', 'vestito', 'sandali'].includes(t)) s += 1.5
  if (hot && ['maglione', 'cappotto', 'piumino', 'felpa', 'stivali', 'cardigan'].includes(t)) s -= 3
  if ((a.includes('pioggia') || a.includes('temporale')) && ['sandali', 'ballerine', 'tacchi'].includes(t)) s -= 3
  if ((a.includes('pioggia') || a.includes('temporale')) && ['stivali', 'sneakers', 'giacca'].includes(t)) s += 1
  return s
}

function scoreOutfit(chosen: { item: Item; role: Role }[], day?: DayWeather, palette?: string[]) {
  let s = 0
  for (let i = 0; i < chosen.length; i++) for (let j = i + 1; j < chosen.length; j++) s += pairScore(chosen[i], chosen[j])
  const colorful = chosen.filter((c) => c.item.color && !neutralKind(c.item.color))
  // più di due colori veri: troppo
  const hues: number[] = []
  for (const c of colorful) {
    const h = hexToLch(c.item.color!).h
    if (!hues.some((x) => hueGap(x, h) < 25)) hues.push(h)
  }
  if (hues.length > 2) s -= 4 * (hues.length - 2)
  for (const c of chosen) s += weatherScore(c.item, day)
  if (palette?.length) {
    const used = new Set<number>()
    for (const c of chosen) {
      if (!c.item.color) continue
      const d = palette.map((p) => colorDistance(p, c.item.color!))
      const best = d.indexOf(Math.min(...d))
      s += 3 - d[best] * 18 // vicino alla palette = bene
      used.add(best)
    }
    s += used.size * 1.2 // usa più colori della palette
  }
  return s
}

const rand = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]

/**
 * Genera un outfit: prova molte combinazioni e sceglie a caso fra le migliori (così ogni volta è diverso).
 */
export function generateOutfit(
  categories: Category[],
  itemsByCategory: Map<string, Item[]>,
  opts: { day?: DayWeather; palette?: string[]; tries?: number } = {},
): Picks {
  const slots: Slot[] = categories
    .map((cat, i) => ({ cat, role: roleOf(cat, i), items: itemsByCategory.get(cat.id) ?? [] }))
    .filter((s) => s.items.length > 0)
  const hasDress = slots.some((s) => s.role === 'dress')
  const candidates: { picks: Picks; score: number }[] = []

  for (let t = 0; t < (opts.tries ?? 400); t++) {
    const useDress = hasDress && Math.random() < 0.3
    const picks: Picks = {}
    const chosen: { item: Item; role: Role }[] = []
    for (const s of slots) {
      let item: Item | null = null
      if (s.role === 'dress') item = useDress ? rand(s.items) : null
      else if ((s.role === 'top' || s.role === 'bottom') && useDress) item = null
      else if (s.role === 'top' || s.role === 'bottom' || s.role === 'shoes') item = rand(s.items)
      else item = Math.random() < 0.55 ? rand(s.items) : null // capispalla, borse, accessori: facoltativi
      // col freddo un capospalla ci vuole
      if (s.role === 'outer' && !item && opts.day && opts.day.tmax <= 12) item = rand(s.items)
      picks[s.cat.id] = item?.id ?? null
      if (item) chosen.push({ item, role: s.role })
    }
    candidates.push({ picks, score: scoreOutfit(chosen, opts.day, opts.palette) })
  }
  candidates.sort((a, b) => b.score - a.score)
  const top = candidates.slice(0, Math.max(1, Math.ceil(candidates.length * 0.03)))
  return rand(top).picks
}

/** Gioielli adatti all'outfit: il metallo giusto per il capo principale, uno per tipo, al massimo due. */
export function jewelsFor(picks: Picks, categories: Category[], itemsById: Map<string, Item>, jewelry: Item[]) {
  const main = categories
    .map((c, i) => ({ role: roleOf(c, i), item: picks[c.id] ? itemsById.get(picks[c.id]!) : undefined }))
    .find((x) => (x.role === 'dress' || x.role === 'top') && x.item?.color)?.item
  if (!main?.color || !jewelry.length) return []
  const metals = metalFor(main.color)
  const byCat = new Map<string, Item[]>()
  for (const j of jewelry) if (j.metal && metals.includes(j.metal)) byCat.set(j.categoryId, [...(byCat.get(j.categoryId) ?? []), j])
  return [...byCat.values()]
    .sort(() => Math.random() - 0.5)
    .slice(0, 2)
    .map((list) => rand(list).id)
}

/** Palette pronte per "outfit da palette". */
export const PALETTES: { name: string; colors: string[] }[] = [
  { name: 'Navy & cream', colors: ['#1f2a44', '#efe6d2', '#b5865a'] },
  { name: 'Earth', colors: ['#c0603f', '#b5865a', '#6b7041', '#efe6d2'] },
  { name: 'Pastel', colors: ['#f7cdd8', '#bcd8ee', '#a8dcc0', '#f4e3a1'] },
  { name: 'Black & white', colors: ['#1c1c1e', '#f7f6f2', '#8e8e93'] },
  { name: 'Red & blue', colors: ['#c1121f', '#003049', '#fdf0d5', '#669bbc'] },
  { name: 'Sage', colors: ['#9caf88', '#efe6d2', '#5e3d2a'] },
]
