/**
 * Motore colori di FitOut.
 * - estrae i colori di un capo dalla foto ritagliata
 * - dà un nome italiano ai colori
 * - suggerisce abbinamenti con la regola 60·30·10:
 *   capo principale (60%), secondo capo (30%), dettaglio (10%).
 * Lavora in OKLCH, uno spazio colore in cui ruotare la tinta dà risultati "naturali".
 */

export type Metal = 'oro' | 'argento' | 'oro rosa' | 'altro'

interface Lab { L: number; a: number; b: number }
export interface Lch { L: number; C: number; h: number }

// ---------- conversioni ----------

const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function rgbToHex(r: number, g: number, b: number) {
  const c = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`
}

function rgbToLab(r: number, g: number, b: number): Lab {
  const R = toLin(r / 255), G = toLin(g / 255), B = toLin(b / 255)
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  }
}

function labToRgbLinear({ L, a, b }: Lab): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

const labToLch = ({ L, a, b }: Lab): Lch => ({ L, C: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 })
const lchToLab = ({ L, C, h }: Lch): Lab => ({ L, a: C * Math.cos((h * Math.PI) / 180), b: C * Math.sin((h * Math.PI) / 180) })

export const hexToLch = (hex: string) => labToLch(rgbToLab(...hexToRgb(hex)))

/** Da OKLCH a hex, riducendo la saturazione finché il colore è mostrabile. */
export function lchToHex(c: Lch) {
  let C = c.C
  for (let i = 0; i < 30; i++) {
    const rgb = labToRgbLinear(lchToLab({ ...c, C }))
    if (rgb.every((v) => v >= -0.0005 && v <= 1.0005)) {
      const [r, g, b] = rgb.map((v) => toSrgb(Math.min(1, Math.max(0, v))) * 255)
      return rgbToHex(r, g, b)
    }
    C *= 0.9
  }
  const [r, g, b] = labToRgbLinear(lchToLab({ ...c, C: 0 })).map((v) => toSrgb(Math.min(1, Math.max(0, v))) * 255)
  return rgbToHex(r, g, b)
}

function distLab(x: Lab, y: Lab) {
  return Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b)
}

export function colorDistance(h1: string, h2: string) {
  return distLab(rgbToLab(...hexToRgb(h1)), rgbToLab(...hexToRgb(h2)))
}

// ---------- nomi ----------

const NAMES: [string, string][] = [
  ['black', '#1c1c1e'], ['charcoal', '#3b3b3f'], ['grey', '#8e8e93'], ['pearl grey', '#c9c9cc'],
  ['white', '#f7f6f2'], ['cream', '#efe6d2'], ['beige', '#d6c2a3'], ['sand', '#c8ad84'],
  ['camel', '#b5865a'], ['cognac', '#8b5a32'], ['brown', '#5e3d2a'], ['chocolate', '#3d2620'],
  ['navy', '#1f2a44'], ['blue', '#2c4f9e'], ['electric blue', '#2f5bea'], ['denim', '#4a6a94'],
  ['light blue', '#8fb5e0'], ['sky blue', '#bcd8ee'], ['powder blue', '#7b9cb8'],
  ['turquoise', '#2fb5b0'], ['teal', '#208087'], ['pale aqua', '#a6dcd8'], ['aqua', '#85ced1'], ['petrol', '#1f5c63'],
  ['sage', '#9caf88'], ['mint', '#a8dcc0'], ['olive', '#6b7041'], ['khaki', '#4b5320'],
  ['bottle green', '#1f4a33'], ['emerald', '#1d8a5a'], ['grass green', '#4caf50'], ['lime', '#b5d33d'],
  ['yellow', '#f2d33a'], ['butter yellow', '#f4e3a1'], ['mustard', '#c9a033'], ['ochre', '#b9832f'],
  ['orange', '#e8792c'], ['peach', '#f6b99a'], ['apricot', '#f0a56b'], ['terracotta', '#c0603f'], ['rust', '#9a4a2b'],
  ['coral', '#ef7b6b'], ['red', '#c5282f'], ['cherry red', '#9e1b32'], ['burgundy', '#6d1f2f'],
  ['blush', '#e8bdb5'], ['pink', '#f0a3b6'], ['baby pink', '#f7cdd8'], ['dusty rose', '#c48e8e'],
  ['fuchsia', '#d63384'], ['magenta', '#be3455'], ['lilac', '#c8a8d8'], ['lavender', '#b5b0de'], ['wisteria', '#9a90ee'], ['periwinkle', '#6667ab'],
  ['purple', '#6a3d9a'], ['plum', '#5a2a48'], ['mauve', '#a87b99'],
]
const NAME_LABS = NAMES.map(([n, h]) => [n, rgbToLab(...hexToRgb(h))] as const)

export function colorName(hex: string) {
  const lab = rgbToLab(...hexToRgb(hex))
  let best = NAME_LABS[0]
  let bestD = Infinity
  for (const e of NAME_LABS) {
    const d = distLab(lab, e[1])
    if (d < bestD) {
      bestD = d
      best = e
    }
  }
  return best[0]
}

// ---------- estrazione dalla foto ----------

export interface Swatch { hex: string; share: number }

/** Colori principali dei pixel non trasparenti (k-means in OKLab), dal più presente. */
export async function extractPalette(blob: Blob, k = 4): Promise<Swatch[]> {
  const bmp = await createImageBitmap(blob)
  const size = 56
  const scale = size / Math.max(bmp.width, bmp.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bmp.width * scale))
  canvas.height = Math.max(1, Math.round(bmp.height * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data

  const px: Lab[] = []
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 200) px.push(rgbToLab(data[i], data[i + 1], data[i + 2]))
  }
  if (px.length === 0) return [{ hex: '#8e8e93', share: 1 }]

  // inizializzazione deterministica: punti sparsi lungo la luminosità
  const sorted = [...px].sort((p, q) => p.L - q.L)
  let centers = Array.from({ length: Math.min(k, px.length) }, (_, i) =>
    ({ ...sorted[Math.floor(((i + 0.5) / k) * sorted.length)] }),
  )
  const assign = new Array<number>(px.length).fill(0)
  for (let iter = 0; iter < 12; iter++) {
    for (let i = 0; i < px.length; i++) {
      let best = 0, bestD = Infinity
      for (let c = 0; c < centers.length; c++) {
        const d = distLab(px[i], centers[c])
        if (d < bestD) { bestD = d; best = c }
      }
      assign[i] = best
    }
    centers = centers.map((old, c) => {
      let L = 0, a = 0, b = 0, n = 0
      for (let i = 0; i < px.length; i++) if (assign[i] === c) { L += px[i].L; a += px[i].a; b += px[i].b; n++ }
      return n ? { L: L / n, a: a / n, b: b / n } : old
    })
  }
  const counts = centers.map((_, c) => assign.filter((x) => x === c).length)
  const swatches = centers
    .map((c, i) => ({ hex: lchToHex(labToLch(c)), share: counts[i] / px.length }))
    .filter((s) => s.share > 0.04)
    .sort((x, y) => y.share - x.share)

  // unisce i colori quasi uguali
  const merged: Swatch[] = []
  for (const s of swatches) {
    const twin = merged.find((m) => colorDistance(m.hex, s.hex) < 0.06)
    if (twin) twin.share += s.share
    else merged.push({ ...s })
  }
  return merged
}

// ---------- classificazione ----------

type Neutral = 'nero' | 'bianco' | 'grigio' | 'chiaro caldo' | 'scuro caldo' | 'navy-denim'

/** I "neutri" della moda: stanno con tutto. Il denim e il blu navy contano come neutri. */
export function neutralKind(hex: string): Neutral | null {
  const { L, C, h } = hexToLch(hex)
  const blueish = h > 215 && h < 285
  if (blueish && C < 0.13 && L < 0.62) return 'navy-denim'
  if (C < 0.035) {
    if (L < 0.32) return 'nero'
    if (L > 0.9) return 'bianco'
    return 'grigio'
  }
  const warm = h > 35 && h < 100
  if (warm && C < 0.085) return L > 0.72 ? 'chiaro caldo' : 'scuro caldo'
  return null
}

const isWarm = (h: number) => h < 110 || h > 340

/** Il metallo dei gioielli che valorizza questo colore. */
export function metalFor(hex: string): Metal[] {
  const n = neutralKind(hex)
  if (n === 'nero' || n === 'bianco') return ['oro', 'argento']
  if (n === 'grigio' || n === 'navy-denim') return ['argento']
  if (n) return ['oro']
  const { h } = hexToLch(hex)
  if (h > 340 || h < 20) return ['oro rosa', 'oro'] // rosa e rossi
  return isWarm(h) ? ['oro'] : ['argento']
}

/** Indovina il metallo di un gioiello dal suo colore principale. */
export function guessMetal(hex: string): Metal {
  const { L, C, h } = hexToLch(hex)
  if (C < 0.04) return 'argento'
  if (h >= 65 && h <= 105 && C < 0.16) return 'oro'
  if (h >= 25 && h < 65 && L > 0.55 && C < 0.12) return 'oro rosa'
  return 'altro'
}

// ---------- abbinamenti ----------

export interface Suggestion { hex: string; name: string }

export interface Advice {
  main: Suggestion
  neutral: Neutral | null
  /** 30%: colori da indossare come secondo capo intero */
  together: Suggestion[]
  togetherWhy: string
  /** 10%: colori solo per un dettaglio */
  accent: Suggestion[]
  accentWhy: string
  metals: Metal[]
  /** la ricetta consigliata: [capo principale, secondo capo, dettaglio] */
  recipe: [Suggestion, Suggestion, Suggestion]
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
const sug = (hex: string): Suggestion => ({ hex, name: colorName(hex) })
const rot = (h: number, d: number) => (h + d + 360) % 360

function uniqueByName(list: Suggestion[], exclude: string[] = []) {
  const seen = new Set(exclude)
  return list.filter((s) => (seen.has(s.name) ? false : (seen.add(s.name), true)))
}

const N = {
  bianco: '#f7f6f2', panna: '#efe6d2', beige: '#d6c2a3', cammello: '#b5865a', marrone: '#5e3d2a',
  grigio: '#8e8e93', navy: '#1f2a44', nero: '#1c1c1e', denim: '#4a6a94',
}

/** Coppie già collaudate per ogni tipo di neutro. */
const NEUTRAL_PAIRS: Record<Neutral, { together: string[]; accent: string[] }> = {
  nero: { together: [N.bianco, N.cammello, '#c5282f', '#e8bdb5'], accent: ['#c5282f', '#be3455', '#2f5bea'] },
  bianco: { together: [N.navy, N.denim, '#9caf88', '#c0603f'], accent: ['#c5282f', '#2fb5b0', '#f2d33a'] },
  grigio: { together: ['#e8bdb5', '#6d1f2f', N.navy, N.bianco], accent: ['#c5282f', '#d63384', '#c9a033'] },
  'chiaro caldo': { together: [N.bianco, N.navy, '#6b7041', N.marrone], accent: ['#c0603f', '#6d1f2f', '#2fb5b0'] },
  'scuro caldo': { together: [N.panna, N.denim, '#6b7041', '#6d1f2f'], accent: ['#c9a033', '#ef7b6b', '#1f5c63'] },
  'navy-denim': { together: [N.bianco, N.cammello, N.panna, N.grigio], accent: ['#c5282f', '#c9a033', '#f0a3b6'] },
}

/**
 * Consigli per un capo di questo colore.
 * @param yearColor colore Pantone dell'anno, proposto come dettaglio quando sta bene.
 */
export function adviseFor(hex: string, yearColor?: string): Advice {
  const main = sug(hex)
  const c = hexToLch(hex)
  const neutral = neutralKind(hex)
  const metals = metalFor(hex)

  if (neutral) {
    const p = NEUTRAL_PAIRS[neutral]
    const accent = uniqueByName([...(yearColor ? [sug(yearColor)] : []), ...p.accent.map(sug)], [main.name]).slice(0, 4)
    const together = uniqueByName(p.together.map(sug), [main.name]).slice(0, 4)
    return {
      main, neutral, metals,
      together,
      togetherWhy: `${cap(main.name)} is a neutral: it goes with almost everything, even as a base for a bold color.`,
      accent,
      accentWhy: 'A pop of bright color on a neutral base (bag, shoes, earrings, scarf) lights up the whole look.',
      recipe: [main, together[0], accent[0]],
    }
  }

  const warm = isWarm(c.h)
  // secondo capo: neutri adatti alla temperatura del colore + tono su tono + analoghi
  const neutrals = (warm ? [N.panna, N.cammello, N.denim, N.bianco] : [N.bianco, N.grigio, N.navy, N.nero])
    .filter((n) => Math.abs(hexToLch(n).L - c.L) > 0.12)
  const tonal = lchToHex({ L: c.L > 0.6 ? c.L - 0.25 : c.L + 0.25, C: c.C * 0.55, h: c.h })
  const analog = lchToHex({ L: c.L, C: c.C * 0.75, h: rot(c.h, c.h > 180 ? -32 : 32) })
  const together = uniqueByName([...neutrals.map(sug), sug(tonal), sug(analog)], [main.name]).slice(0, 5)

  // dettaglio: complementare e "quasi complementari", abbastanza vivi da fare da punto luce
  const accL = c.L > 0.82 ? 0.68 : 0.75
  const accC = Math.max(0.11, Math.min(0.15, c.C))
  const comp = lchToHex({ L: accL, C: accC, h: rot(c.h, 190) })
  const split1 = lchToHex({ L: accL, C: accC, h: rot(c.h, 155) })
  const split2 = lchToHex({ L: accL, C: accC, h: rot(c.h, 222) })
  const yearOk = yearColor && colorDistance(yearColor, hex) > 0.12 && !neutralKind(yearColor)
  const accent = uniqueByName([sug(comp), sug(split1), sug(split2), ...(yearOk ? [sug(yearColor)] : [])], [
    main.name,
    ...together.map((t) => t.name),
  ]).slice(0, 4)

  return {
    main, neutral, metals,
    together,
    togetherWhy: 'Neutrals and nearby tones: wear them as a full piece without the colors clashing.',
    accent,
    accentWhy: `These are the opposites of ${main.name}: a detail adds light, a full piece would be too much.`,
    recipe: [main, together[0], accent[0] ?? sug(comp)],
  }
}

/** Testo leggibile sopra un colore di sfondo. */
export const inkOn = (hex: string) => (hexToLch(hex).L > 0.68 ? '#2c2420' : '#fffaf4')

/** Elementi il cui colore è vicino a uno dei colori dati, dal più simile. */
export function closeItems<T extends { color?: string }>(items: T[], hexes: string[], max = 8, threshold = 0.1) {
  return items
    .filter((i) => i.color)
    .map((i) => ({ i, d: Math.min(...hexes.map((h) => colorDistance(h, i.color!))) }))
    .filter((x) => x.d < threshold)
    .sort((a, b) => a.d - b.d)
    .slice(0, max)
    .map((x) => x.i)
}
