import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Metal, Swatch } from './color'
import type { Adjust } from './image'

export type Section = 'armadio' | 'sport' | 'portagioie'

/** I capi Sport usano gli stessi tipi dell'armadio. */
export const typeSection = (s: Section): 'armadio' | 'portagioie' => (s === 'portagioie' ? 'portagioie' : 'armadio')

export interface Category {
  id: string
  name: string
  order: number
  /** Altezza relativa della fascia nella vista Outfit. */
  weight: number
  /** Le categorie senza section (create prima della v2) sono dell'armadio. */
  section?: Section
  /** nascosta dalle fasce della home */
  hidden?: boolean
}

export interface Item {
  id: string
  categoryId: string
  name: string
  /** PNG ritagliato (o foto originale se il ritaglio non è stato usato). */
  image: Blob
  createdAt: number
  /** Colore principale (rilevato dalla foto o scelto a mano). */
  color?: string
  /** Colori rilevati nella foto, dal più presente. */
  palette?: Swatch[]
  /** Solo per i gioielli. */
  metal?: Metal
  /** tipo riconosciuto dall'AI (id di taxonomy.ts) */
  type?: string
  /** immagine prima delle regolazioni di luce e colore */
  source?: Blob
  /** miniatura (WebP ≤600 px) per griglie e fasce: decodificare il PNG intero per ogni card pesava */
  thumb?: Blob
  adjust?: Adjust
}

/** Una foto del Runway: lei con l'outfit del giorno, ritagliata. */
export interface Look {
  id: string
  image: Blob
  /** AAAA-MM-GG */
  date: string
  createdAt: number
}

/** Un outfit salvato: per ogni categoria il capo scelto, o null = nessuno. */
export interface Outfit {
  id: string
  picks: Record<string, string | null>
  /** gioielli scelti per l'outfit */
  jewels?: string[]
  /** stili scelti da lei: Casual, Smart casual, Elegant… */
  tags?: string[]
  createdAt: number
}

/** Un giorno del calendario con l'outfit pianificato. */
export interface Plan {
  /** AAAA-MM-GG */
  date: string
  /** outfit dai preferiti… */
  outfitId: string | null
  /** …oppure un outfit suggerito, salvato solo qui (non finisce nei preferiti) */
  picks?: Record<string, string | null>
  jewels?: string[]
  /** non più usato (c'era la ricerca dell'occasione) */
  occasion?: string
}

/** Un capo visto in giro (screenshot o foto). Le bozze spariscono dopo 30 giorni se non salvate. */
export interface WishItem {
  id: string
  image: Blob
  status: 'bozza' | 'wishlist'
  brand: string
  name: string
  link: string
  price: string
  color?: string
  palette?: Swatch[]
  type?: string
  createdAt: number
  /** quando è stata mandata la notifica dei 14 giorni */
  remindedAt?: number
}

interface FitOutDB extends DBSchema {
  categories: { key: string; value: Category }
  items: { key: string; value: Item; indexes: { byCategory: string } }
  outfits: { key: string; value: Outfit }
  plans: { key: string; value: Plan }
  looks: { key: string; value: Look }
  wishlist: { key: string; value: WishItem }
}

const DEFAULT_CATEGORIES: Category[] = [
  { id: 'sopra', name: 'Tops', order: 1, weight: 1.15, section: 'armadio' },
  { id: 'sotto', name: 'Bottoms', order: 2, weight: 1.25, section: 'armadio' },
  { id: 'scarpe', name: 'Shoes', order: 3, weight: 0.6, section: 'armadio' },
]

const SPORT_CATEGORIES: Category[] = [
  { id: 'sport-sopra', name: 'Tops', order: 51, weight: 1.15, section: 'sport' },
  { id: 'sport-sotto', name: 'Bottoms', order: 52, weight: 1.25, section: 'sport' },
  { id: 'sport-scarpe', name: 'Shoes', order: 53, weight: 0.6, section: 'sport' },
]

/** Nomi italiani delle versioni precedenti → inglese (solo se non rinominati da lei). */
const RENAME: Record<string, string> = {
  Sopra: 'Tops', Sotto: 'Bottoms', Scarpe: 'Shoes', Collane: 'Necklaces', Orecchini: 'Earrings', Anelli: 'Rings',
  Bracciali: 'Bracelets', Orologi: 'Watches', Abiti: 'Dresses', Capispalla: 'Outerwear', Borse: 'Bags', Accessori: 'Accessories',
}

const JEWELRY_CATEGORIES: Category[] = [
  { id: 'collane', name: 'Necklaces', order: 101, weight: 1, section: 'portagioie' },
  { id: 'orecchini', name: 'Earrings', order: 102, weight: 1, section: 'portagioie' },
  { id: 'anelli', name: 'Rings', order: 103, weight: 1, section: 'portagioie' },
  { id: 'bracciali', name: 'Bracelets', order: 104, weight: 1, section: 'portagioie' },
]

export const sectionOf = (c: Category): Section => c.section ?? 'armadio'

let dbPromise: Promise<IDBPDatabase<FitOutDB>> | null = null

function db() {
  dbPromise ??= openDB<FitOutDB>('fitout', 6, {
    upgrade(d, oldVersion, _newVersion, tx) {
      if (oldVersion < 1) {
        const cats = d.createObjectStore('categories', { keyPath: 'id' })
        const items = d.createObjectStore('items', { keyPath: 'id' })
        items.createIndex('byCategory', 'categoryId')
        d.createObjectStore('outfits', { keyPath: 'id' })
        for (const c of DEFAULT_CATEGORIES) void cats.put(c)
      }
      if (oldVersion < 2) {
        const cats = tx.objectStore('categories')
        for (const c of JEWELRY_CATEGORIES) void cats.put(c)
      }
      if (oldVersion < 3) d.createObjectStore('plans', { keyPath: 'date' })
      if (oldVersion < 4) d.createObjectStore('looks', { keyPath: 'id' })
      if (oldVersion < 5) d.createObjectStore('wishlist', { keyPath: 'id' })
      if (oldVersion < 6) {
        const cats = tx.objectStore('categories')
        for (const c of SPORT_CATEGORIES) void cats.put(c)
        if (oldVersion >= 1)
          void cats.getAll().then((all) => {
            for (const c of all) if (RENAME[c.name] && c.section !== 'sport') void cats.put({ ...c, name: RENAME[c.name] })
          })
      }
    },
  })
  return dbPromise
}

export const newId = () => crypto.randomUUID()

export async function loadAll() {
  const d = await db()
  const [categories, items, outfits, plans, looks, wishlist] = await Promise.all([
    d.getAll('categories'),
    d.getAll('items'),
    d.getAll('outfits'),
    d.getAll('plans'),
    d.getAll('looks'),
    d.getAll('wishlist'),
  ])
  categories.sort((a, b) => a.order - b.order)
  items.sort((a, b) => a.createdAt - b.createdAt)
  outfits.sort((a, b) => b.createdAt - a.createdAt)
  looks.sort((a, b) => b.createdAt - a.createdAt)
  wishlist.sort((a, b) => b.createdAt - a.createdAt)
  return { categories, items, outfits, plans, looks, wishlist }
}

export async function putCategories(cats: Category[]) {
  const tx = (await db()).transaction('categories', 'readwrite')
  await Promise.all([...cats.map((c) => tx.store.put(c)), tx.done])
}

/** Elimina la categoria e tutti i suoi capi. */
export async function deleteCategory(id: string) {
  const tx = (await db()).transaction(['categories', 'items'], 'readwrite')
  const items = tx.objectStore('items')
  const keys = await items.index('byCategory').getAllKeys(id)
  await Promise.all([
    tx.objectStore('categories').delete(id),
    ...keys.map((k) => items.delete(k)),
    tx.done,
  ])
}

export async function putItem(item: Item) {
  await (await db()).put('items', item)
}

export async function deleteItem(id: string) {
  await (await db()).delete('items', id)
}

export async function putOutfit(outfit: Outfit) {
  await (await db()).put('outfits', outfit)
}

export async function deleteOutfit(id: string) {
  await (await db()).delete('outfits', id)
}

export async function putPlan(plan: Plan) {
  await (await db()).put('plans', plan)
}

export async function deletePlan(date: string) {
  await (await db()).delete('plans', date)
}

export async function putLook(look: Look) {
  await (await db()).put('looks', look)
}

export async function deleteLook(id: string) {
  await (await db()).delete('looks', id)
}

export async function putWish(w: WishItem) {
  await (await db()).put('wishlist', w)
}

export async function deleteWish(id: string) {
  await (await db()).delete('wishlist', id)
}
