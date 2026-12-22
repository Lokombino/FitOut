import { UpdateBar } from './components/UpdateBar'
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, Heart, House, LayoutGrid, Plus, Shirt } from 'lucide-react'
import * as db from './db'
import { sectionOf, type Category, type Item, type Look, type Outfit, type Plan, type Section } from './db'
import { extractPalette, guessMetal } from './color'
import {
  cachedForecast, dayOf, fetchForecast, isoDate, isStale, locate, savedPlace, setPlace, type Forecast, type Place,
} from './weather'
import { OutfitView, type Picks } from './views/OutfitView'
import { HomeView } from './views/HomeView'
import { WardrobeView } from './views/WardrobeView'
import type { NewItem } from './components/AddItemSheet'
import { typeById } from './taxonomy'
import { makeThumb, type Adjust } from './image'
import type { Draft } from './components/Pickers'
import { generateOutfit, jewelsFor } from './outfit'
import { askNotifications, cancelDraftReminder, checkDrafts, REMINDER_TEXT, scheduleDraftReminder, sendReminder } from './wishlist'
import type { WishItem } from './db'

// caricati solo quando servono: l'avvio legge meno codice
const Onboarding = lazy(() => import('./components/Onboarding').then((m) => ({ default: m.Onboarding })))
const FavoritesView = lazy(() => import('./views/FavoritesView').then((m) => ({ default: m.FavoritesView })))
const CalendarView = lazy(() => import('./views/CalendarView').then((m) => ({ default: m.CalendarView })))
const RunwayView = lazy(() => import('./views/RunwayView').then((m) => ({ default: m.RunwayView })))
const WishlistView = lazy(() => import('./views/WishlistView').then((m) => ({ default: m.WishlistView })))
const AddItemSheet = lazy(() => import('./components/AddItemSheet').then((m) => ({ default: m.AddItemSheet })))
const ItemSheet = lazy(() => import('./components/ItemSheet').then((m) => ({ default: m.ItemSheet })))
const WeatherSheet = lazy(() => import('./components/Weather').then((m) => ({ default: m.WeatherSheet })))
const OutfitPicker = lazy(() => import('./components/Pickers').then((m) => ({ default: m.OutfitPicker })))
const OutfitSheet = lazy(() => import('./components/OutfitSheet').then((m) => ({ default: m.OutfitSheet })))
const PaletteSheet = lazy(() => import('./components/PaletteSheet').then((m) => ({ default: m.PaletteSheet })))

type Tab = 'home' | 'outfit' | 'armadio' | 'calendario' | 'preferiti'
const PICKS_KEY = 'fitout.picks'
const MODE_KEY = 'fitout.mode'
export type Mode = 'armadio' | 'sport'

const BASE_ORDER: Record<Section, number> = { armadio: 0, sport: 50, portagioie: 100 }

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '') as T
  } catch {
    return fallback
  }
}

/** Colori rilevati dalla foto (per i gioielli anche il metallo) e miniatura: da rifare quando cambia l'immagine. */
async function withColors(item: Item, jewel: boolean): Promise<Item> {
  const thumb = await makeThumb(item.image).catch(() => undefined)
  try {
    const palette = item.palette ?? (await extractPalette(item.image))
    const color = item.color ?? palette[0]?.hex
    return { ...item, thumb, palette, color, metal: jewel ? (item.metal ?? (color ? guessMetal(color) : 'altro')) : item.metal }
  } catch {
    return { ...item, thumb }
  }
}

export default function App() {
  const [loaded, setLoaded] = useState(false)
  const [categories, setCategories] = useState<Category[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [outfits, setOutfits] = useState<Outfit[]>([])
  const [plans, setPlans] = useState<Plan[]>([])
  const [looks, setLooks] = useState<Look[]>([])
  const [favSeg, setFavSeg] = useState<'preferiti' | 'runway' | 'wishlist'>('preferiti')
  const [wishes, setWishes] = useState<WishItem[]>([])
  const [addingWish, setAddingWish] = useState(false)
  const [tab, setTab] = useState<Tab>('home')
  const [adding, setAdding] = useState<{ section: Section; categoryId?: string } | null>(null)
  const [openItemId, setOpenItemId] = useState<string | null>(null)
  const [sheet, setSheet] = useState<'weather' | 'palette' | null>(null)
  const [choosingDate, setChoosingDate] = useState<string | null>(null)
  const [pendingOutfit, setPendingOutfit] = useState<Outfit | null>(null)
  const [forecast, setForecast] = useState<Forecast | null>(cachedForecast)
  const [weatherError, setWeatherError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [onboarded, setOnboarded] = useState(() => !!localStorage.getItem('fitout.onboarded'))
  const [name, setName] = useState(() => localStorage.getItem('fitout.name') ?? '')
  const [picks, setPicks] = useState<Picks>(() => readJson(PICKS_KEY, {}))
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem(MODE_KEY) === 'sport' ? 'sport' : 'armadio'))
  const [wardSeg, setWardSeg] = useState<Section>(mode)
  const [openOutfitId, setOpenOutfitId] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const all = await db.loadAll()
    setCategories(all.categories)
    setItems(all.items)
    setOutfits(all.outfits)
    setPlans(all.plans)
    setLooks(all.looks)
    setWishes(all.wishlist)
    setLoaded(true)
    return all
  }, [])

  // ---------- meteo ----------
  const loadWeather = useCallback(async (place?: Place) => {
    try {
      let p = place ?? savedPlace()
      if (!p) {
        p = await locate()
        setPlace(p)
      }
      setForecast(await fetchForecast(p))
      setWeatherError(null)
    } catch (e) {
      const denied = e instanceof GeolocationPositionError
      setWeatherError(denied ? 'Location unavailable: pick a city.' : navigator.onLine ? 'Weather unavailable.' : null)
    }
  }, [])

  /** Bozze: elimina quelle oltre i 30 giorni, ricorda quelle a 14 giorni. */
  const checkWishDrafts = useCallback(async () => {
    const { wishlist } = await db.loadAll()
    const { expired, toRemind } = checkDrafts(wishlist)
    for (const w of expired) await db.deleteWish(w.id)
    if (toRemind.length) {
      const sent = await sendReminder(toRemind.length)
      if (!sent) setToast(REMINDER_TEXT)
      for (const w of toRemind) await db.putWish({ ...w, remindedAt: Date.now() })
    }
    if (expired.length || toRemind.length) await reload()
  }, [reload])

  useEffect(() => {
    void (async () => {
      await checkWishDrafts()
      const all = await reload()
      // Capi salvati prima che esistessero i colori o le miniature: li calcolo ora, una volta sola.
      const jewelCats = new Set(all.categories.filter((c) => sectionOf(c) === 'portagioie').map((c) => c.id))
      const missing = all.items.filter((i) => !i.palette || !i.thumb)
      for (const it of missing) await db.putItem(await withColors(it, jewelCats.has(it.categoryId)))
      if (missing.length) await reload()
    })()
    void navigator.storage?.persist?.()

    if (isStale(cachedForecast())) void loadWeather()
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      void checkWishDrafts()
      if (isStale(cachedForecast())) void loadWeather()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [reload, loadWeather, checkWishDrafts])

  useEffect(() => localStorage.setItem(PICKS_KEY, JSON.stringify(picks)), [picks])
  useEffect(() => localStorage.setItem(MODE_KEY, mode), [mode])

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), 2000)
    return () => window.clearTimeout(t)
  }, [toast])

  // ---------- dati derivati ----------
  const today = isoDate()
  const todayWeather = dayOf(forecast, today)

  const bySection = useMemo(() => {
    const m: Record<Section, Category[]> = { armadio: [], sport: [], portagioie: [] }
    for (const c of categories) m[sectionOf(c)].push(c)
    return m
  }, [categories])
  // capi indossabili: armadio normale + sport (per collage e calendario); wearCats = quelli della modalità attuale
  const wardrobeCats = useMemo(() => [...bySection.armadio, ...bySection.sport], [bySection])
  const wearCats = bySection[mode]
  const jewelCats = bySection.portagioie

  const itemsByCategory = useMemo(() => {
    const m = new Map<string, Item[]>()
    for (const c of categories) m.set(c.id, [])
    for (const it of items) m.get(it.categoryId)?.push(it)
    return m
  }, [categories, items])

  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const outfitsById = useMemo(() => new Map(outfits.map((o) => [o.id, o])), [outfits])
  const plansByDate = useMemo(() => new Map(plans.map((p) => [p.date, p])), [plans])
  const wardrobe = useMemo(() => wardrobeCats.flatMap((c) => itemsByCategory.get(c.id) ?? []), [wardrobeCats, itemsByCategory])
  // in copertina: i capi da indossare, i più recenti prima
  const homeItems = useMemo(() => [...wardrobe].sort((a, b) => b.createdAt - a.createdAt).slice(0, 40), [wardrobe])
  const jewelry = useMemo(() => jewelCats.flatMap((c) => itemsByCategory.get(c.id) ?? []), [jewelCats, itemsByCategory])

  // Le scelte effettive: un capo eliminato o mai scelto vale come "primo capo", null resta "nessuno".
  const effectivePicks = useMemo(() => {
    const out: Picks = {}
    for (const c of wearCats) {
      const list = itemsByCategory.get(c.id) ?? []
      const p = picks[c.id]
      if (p === null) out[c.id] = null
      else if (p && list.some((i) => i.id === p)) out[c.id] = p
      else out[c.id] = list[0]?.id ?? null
    }
    return out
  }, [wearCats, itemsByCategory, picks])


  const pick = (categoryId: string, itemId: string | null) => setPicks((p) => ({ ...p, [categoryId]: itemId }))

  const outfitKey = (o: Pick<Outfit, 'picks' | 'jewels'>) =>
    JSON.stringify(wardrobeCats.map((c) => o.picks[c.id] ?? null))

  // ---------- azioni ----------
  const homeCats = wearCats.filter((c) => !c.hidden)

  /** Outfit a caso, ma che segue le regole di colore e il meteo di oggi. */
  function shuffle(palette?: string[]) {
    setPicks(generateOutfit(homeCats, itemsByCategory, { day: todayWeather, palette }))
  }

  /** Un outfit suggerito per un giorno del calendario. */
  const suggestFor = (date: string): Draft => {
    const p = generateOutfit(homeCats, itemsByCategory, { day: dayOf(forecast, date), tries: 250 })
    return { picks: p, jewels: mode === 'sport' ? [] : jewelsFor(p, homeCats, itemsById, jewelry) }
  }

  /** Salva l'outfit attuale nei preferiti (se non c'è già) e lo restituisce. */
  async function ensureCurrentSaved(): Promise<{ outfit: Outfit; isNew: boolean }> {
    const key = outfitKey({ picks: effectivePicks })
    const existing = outfits.find((o) => outfitKey(o) === key)
    if (existing) return { outfit: existing, isNew: false }
    // i gioielli li sceglie l'app, col metallo giusto per il capo principale
    const jewels = mode === 'sport' ? [] : jewelsFor(effectivePicks, wearCats, itemsById, jewelry)
    const outfit: Outfit = { id: db.newId(), picks: effectivePicks, jewels, tags: mode === 'sport' ? ['Sporty'] : [], createdAt: Date.now() }
    await db.putOutfit(outfit)
    return { outfit, isNew: true }
  }

  async function saveOutfit() {
    const { isNew } = await ensureCurrentSaved()
    await reload()
    setToast(isNew ? 'Saved to favorites' : 'Already in favorites')
  }

  const isJewelCat = (id: string) => jewelCats.some((c) => c.id === id)

  /** Categoria per un tipo riconosciuto: quella prevista, una con lo stesso nome, oppure una nuova. */
  async function resolveCategory(typeId: string | null, section: Section, fallback?: string) {
    const fresh = (await db.loadAll()).categories
    const inSection = fresh.filter((c) => sectionOf(c) === section)
    const t = typeId ? typeById.get(typeId) : undefined
    if (t && t.section === db.typeSection(section)) {
      const catId = t.categoryId && (section === 'sport' ? `sport-${t.categoryId}` : t.categoryId)
      const byId = catId && inSection.find((c) => c.id === catId)
      if (byId) return byId.id
      const byName = inSection.find((c) => c.name.toLowerCase() === t.group.toLowerCase())
      if (byName) return byName.id
      const id = db.newId()
      const order = Math.max(BASE_ORDER[section], ...inSection.map((c) => c.order)) + 1
      await db.putCategories([{ id, name: t.group, order, weight: 0.9, section }])
      return id
    }
    return fallback ?? inSection[0]?.id
  }

  async function addNewItem(section: Section, n: NewItem, fallbackCategory?: string) {
    const categoryId = await resolveCategory(n.typeId, section, fallbackCategory)
    if (!categoryId) return
    const item: Item = {
      id: db.newId(), categoryId, name: n.name, image: n.image, source: n.source, adjust: n.adjust,
      type: n.typeId ?? undefined, createdAt: Date.now(),
    }
    await db.putItem(await withColors(item, section === 'portagioie'))
    if (section !== 'portagioie') pick(categoryId, item.id)
    await reload()
  }

  async function adjustItem(item: Item, image: Blob, adjust: Adjust) {
    const next = await withColors({ ...item, image, adjust, source: item.source ?? item.image, palette: undefined, color: undefined, thumb: undefined }, isJewelCat(item.categoryId))
    await db.putItem(next)
    await reload()
  }

  async function updateItem(item: Item) {
    await db.putItem(item)
    await reload()
  }

  async function deleteItem(id: string) {
    await db.deleteItem(id)
    await reload()
  }

  async function addCategory(name: string, section: Section) {
    const order =
      Math.max(BASE_ORDER[section], ...categories.filter((c) => sectionOf(c) === section).map((c) => c.order)) + 1
    await db.putCategories([{ id: db.newId(), name, order, weight: 1, section }])
    await reload()
  }

  async function renameCategory(id: string, name: string) {
    const c = categories.find((x) => x.id === id)
    if (c) await db.putCategories([{ ...c, name }])
    await reload()
  }

  async function moveCategory(id: string, dir: -1 | 1) {
    const cat = categories.find((c) => c.id === id)
    if (!cat) return
    const list = bySection[sectionOf(cat)]
    const i = list.indexOf(cat)
    const j = i + dir
    if (j < 0 || j >= list.length) return
    const a = list[i], b = list[j]
    await db.putCategories([
      { ...a, order: b.order },
      { ...b, order: a.order },
    ])
    await reload()
  }

  async function deleteCategory(id: string) {
    await db.deleteCategory(id)
    await reload()
  }

  async function deleteOutfit(id: string) {
    await db.deleteOutfit(id)
    await reload()
  }

  function wearOutfit(o: Pick<Outfit, 'picks'>) {
    const sporty = bySection.sport.some((c) => o.picks[c.id])
    setMode(sporty ? 'sport' : 'armadio')
    setPicks((p) => ({ ...p, ...o.picks }))
    setTab('outfit')
  }

  async function savePlan(date: string, change: Partial<Plan>) {
    const old: Plan = plansByDate.get(date) ?? { date, outfitId: null }
    const next = { ...old, ...change }
    if (!next.outfitId && !next.picks) await db.deletePlan(date)
    else await db.putPlan(next)
    await reload()
  }

  async function chooseForDate(date: string, choice: { outfitId: string } | { draft: Draft }) {
    if ('outfitId' in choice) await savePlan(date, { outfitId: choice.outfitId, picks: undefined, jewels: undefined })
    else await savePlan(date, { outfitId: null, picks: choice.draft.picks, jewels: choice.draft.jewels })
    setChoosingDate(null)
  }

  // ---------- wishlist ----------
  async function addWish(n: NewItem) {
    const palette = await extractPalette(n.image).catch(() => undefined)
    const wish: WishItem = {
      id: db.newId(), image: n.image, status: 'bozza', brand: '', name: n.name, link: '', price: '',
      palette, color: palette?.[0]?.hex, type: n.typeId ?? undefined, createdAt: Date.now(),
    }
    await db.putWish(wish)
    await askNotifications()
    void scheduleDraftReminder(wish)
    await reload()
  }

  async function buyWish(w: WishItem) {
    await addNewItem('armadio', { image: w.image, typeId: w.type ?? null, name: [w.brand, w.name].filter(Boolean).join(' ') })
    await db.deleteWish(w.id)
    void cancelDraftReminder(w.id)
    await reload()
    setToast('Added to wardrobe')
  }

  if (!loaded) return <div className="app loading" />

  const openItem = openItemId ? itemsById.get(openItemId) : undefined
  const openOutfit = openOutfitId ? outfitsById.get(openOutfitId) : undefined
  const sectionProps = (section: Section) => ({
    section,
    categories: bySection[section],
    itemsByCategory,
    onAdd: (cid: string) => setAdding({ section, categoryId: cid }),
    onOpenItem: (it: Item) => setOpenItemId(it.id),
    onAddCategory: (name: string) => addCategory(name, section),
    onRenameCategory: renameCategory,
    onMoveCategory: moveCategory,
    onDeleteCategory: deleteCategory,
    onToggleHidden: async (c: Category) => {
      await db.putCategories([{ ...c, hidden: !c.hidden }])
      await reload()
    },
  })

  const switcher = (
    <div className="segment">
      {(['preferiti', 'runway', 'wishlist'] as const).map((k) => (
        <button key={k} className={favSeg === k ? 'active' : ''} onClick={() => setFavSeg(k)}>
          {k === 'preferiti' ? 'Favorites' : k === 'runway' ? 'Runway' : 'Wishlist'}
        </button>
      ))}
    </div>
  )

  const wardSwitcher = (
    <div className="segment">
      {(['armadio', 'sport', 'portagioie'] as const).map((k) => (
        <button
          key={k}
          className={wardSeg === k ? 'active' : ''}
          onClick={() => {
            setWardSeg(k)
            if (k !== 'portagioie') setMode(k)
          }}
        >
          {k === 'armadio' ? 'Everyday' : k === 'sport' ? 'Sport' : 'Jewelry'}
        </button>
      ))}
    </div>
  )

  const TABS = [
    ['home', House, 'Home'],
    ['armadio', LayoutGrid, 'Wardrobe'],
    ['outfit', Shirt, 'Outfit'],
    ['calendario', CalendarDays, 'Calendar'],
    ['preferiti', Heart, 'Favorites'],
  ] as const

  return (
    <div className="app">
      <main>
        <Suspense fallback={null}>
        {tab === 'home' && (
          <HomeView
            name={name}
            items={homeItems}
            forecast={forecast}
            onOpenWeather={() => setSheet('weather')}
            onOpenItem={(it) => setOpenItemId(it.id)}
            onAdd={() => setAdding({ section: 'armadio' })}
          />
        )}
        {tab === 'outfit' && (
          <OutfitView
            categories={homeCats}
            mode={mode}
            onMode={setMode}
            itemsByCategory={itemsByCategory}
            picks={effectivePicks}
            onPick={pick}
            onShuffle={() => shuffle()}
            onSave={saveOutfit}
            onAdd={(cid) => setAdding({ section: mode, categoryId: cid })}
            onOpenItem={(it) => setOpenItemId(it.id)}
            onPalette={() => setSheet('palette')}
          />
        )}
        {tab === 'armadio' && <WardrobeView key={wardSeg} {...sectionProps(wardSeg)} switcher={wardSwitcher} />}
        {tab === 'calendario' && (
          <CalendarView
            plans={plansByDate}
            outfits={outfitsById}
            categories={wardrobeCats}
            itemsById={itemsById}
            forecast={forecast}
            onChoose={setChoosingDate}
            onClear={(date) => savePlan(date, { outfitId: null, picks: undefined, jewels: undefined })}
            onOpenOutfit={wearOutfit}
            pending={pendingOutfit}
            onAssign={(date) => {
              if (pendingOutfit) void savePlan(date, { outfitId: pendingOutfit.id })
              setPendingOutfit(null)
            }}
            onCancelPending={() => setPendingOutfit(null)}
            looks={looks}
          />
        )}
        {tab === 'preferiti' && favSeg === 'preferiti' && (
          <FavoritesView
            switcher={switcher}
            outfits={outfits}
            categories={wardrobeCats}
            itemsById={itemsById}
            onOpen={(o) => setOpenOutfitId(o.id)}
            onPlan={(o) => {
              setPendingOutfit(o)
              setTab('calendario')
            }}
          />
        )}
        {tab === 'preferiti' && favSeg === 'wishlist' && (
          <WishlistView
            switcher={switcher}
            wishes={wishes}
            wardrobe={wardrobe}
            onAdd={() => setAddingWish(true)}
            onUpdate={async (w) => {
              await db.putWish(w)
              if (w.status === 'wishlist') void cancelDraftReminder(w.id)
              await reload()
            }}
            onDelete={async (id) => {
              await db.deleteWish(id)
              void cancelDraftReminder(id)
              await reload()
            }}
            onBuy={buyWish}
            onOpenItem={(it) => setOpenItemId(it.id)}
          />
        )}
        {tab === 'preferiti' && favSeg === 'runway' && (
          <RunwayView
            switcher={switcher}
            looks={looks}
            onSave={async (l) => {
              await db.putLook(l)
              await reload()
            }}
            onDelete={async (id) => {
              await db.deleteLook(id)
              await reload()
            }}
          />
        )}
        </Suspense>
      </main>

      {tab === 'armadio' && bySection[wardSeg].length > 0 && (
        <button className="fab" onClick={() => setAdding({ section: wardSeg })} aria-label="Add">
          <Plus size={26} strokeWidth={1.75} />
        </button>
      )}

      <nav className="tabbar">
        {TABS.map(([id, Icon, label]) => (
          <button key={id} className={`${tab === id ? 'active' : ''}${id === 'outfit' ? ' center' : ''}`} onClick={() => setTab(id)} aria-label={label}>
            <Icon size={22} strokeWidth={tab === id ? 2 : 1.5} />
          </button>
        ))}
      </nav>

      <Suspense fallback={null}>

      {adding && (
        <AddItemSheet
          section={adding.section}
          onSave={(n) => addNewItem(adding.section, n, adding.categoryId)}
          onClose={() => setAdding(null)}
        />
      )}


      {sheet === 'weather' && (
        <WeatherSheet
          forecast={forecast}
          error={weatherError}
          onClose={() => setSheet(null)}
          onUseGps={async () => {
            try {
              const p = await locate()
              setPlace(p)
              await loadWeather(p)
            } catch {
              setWeatherError('Location unavailable: pick a city.')
            }
          }}
          onPickPlace={(p) => {
            setPlace(p)
            void loadWeather(p)
          }}
        />
      )}

      {sheet === 'palette' && (
        <PaletteSheet onPick={(colors) => shuffle(colors)} onClose={() => setSheet(null)} />
      )}

      {addingWish && <AddItemSheet section="armadio" title="New draft" onSave={addWish} onClose={() => setAddingWish(false)} />}

      {choosingDate && (
        <OutfitPicker
          outfits={outfits}
          suggest={() => suggestFor(choosingDate)}
          categories={wardrobeCats}
          itemsById={itemsById}
          onPick={(choice) => chooseForDate(choosingDate, choice)}
          onClose={() => setChoosingDate(null)}
        />
      )}

      {openOutfit && (
        <OutfitSheet
          key={openOutfit.id}
          outfit={openOutfit}
          categories={wardrobeCats}
          itemsById={itemsById}
          onClose={() => setOpenOutfitId(null)}
          onTags={async (tags) => {
            await db.putOutfit({ ...openOutfit, tags })
            await reload()
          }}
          onWear={() => {
            setOpenOutfitId(null)
            wearOutfit(openOutfit)
          }}
          onPlan={() => {
            setOpenOutfitId(null)
            setPendingOutfit(openOutfit)
            setTab('calendario')
          }}
          onDelete={() => {
            setOpenOutfitId(null)
            void deleteOutfit(openOutfit.id)
          }}
        />
      )}

      {openItem && (
        <ItemSheet
          key={openItem.id}
          item={openItem}
          categories={categories}
          wardrobe={wardrobe}
          jewelry={jewelry}
          onClose={() => setOpenItemId(null)}
          onUpdate={updateItem}
          onDelete={() => {
            void deleteItem(openItem.id)
            setOpenItemId(null)
          }}
          onWear={() => {
            pick(openItem.categoryId, openItem.id)
            setOpenItemId(null)
            setTab('outfit')
          }}
          onOpenItem={(it) => setOpenItemId(it.id)}
          onAdjust={(image, adjust) => adjustItem(openItem, image, adjust)}
        />
      )}

      </Suspense>
      <UpdateBar />
      <Suspense fallback={null}>
      {!onboarded && (
        <Onboarding
          onDone={(n) => {
            localStorage.setItem('fitout.onboarded', '1')
            if (n) localStorage.setItem('fitout.name', n)
            setName(n)
            setOnboarded(true)
          }}
        />
      )}
      </Suspense>
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  )
}
