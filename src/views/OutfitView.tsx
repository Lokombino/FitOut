import { Heart, Palette, Plus, Shuffle } from 'lucide-react'
import type { Category, Item } from '../db'
import type { YearColor } from '../pantone'
import type { Forecast } from '../weather'
import type { Mode } from '../App'
import { SwipeBand } from '../components/SwipeBand'
import { WeatherChip } from '../components/Weather'
import { Hero } from '../components/Hero'
import { Ticker } from '../components/Ticker'
import { skyOf, type Sky } from '../weather'
import { blobUrl } from '../image'

export type Picks = Record<string, string | null>

interface Props {
  categories: Category[]
  itemsByCategory: Map<string, Item[]>
  picks: Picks
  onPick: (categoryId: string, itemId: string | null) => void
  onShuffle: () => void
  onSave: () => void
  onAdd: (categoryId: string) => void
  onOpenItem: (item: Item) => void
  yearColor?: YearColor
  onOpenYearColor: () => void
  forecast: Forecast | null
  onOpenWeather: () => void
  mode: Mode
  onMode: (m: Mode) => void
  onPalette: () => void
  name: string
  intro: boolean
  introPaused: boolean
  onIntroEnd: () => void
}

const I = { size: 20, strokeWidth: 1.75 }

const SKY_EN: Record<Sky, string> = {
  sole: 'and sunny',
  'poco nuvoloso': 'and partly cloudy',
  nuvoloso: 'and cloudy',
  nebbia: 'and foggy',
  pioviggine: 'and drizzle',
  pioggia: 'and rain',
  neve: 'and snow',
  temporale: 'and storms',
}

export function OutfitView(p: Props) {
  const total = p.categories.reduce((s, c) => s + (p.itemsByCategory.get(c.id)?.length ?? 0), 0)
  // il primo capo scelto (dall'alto) va in copertina
  let piece: { url: string; name: string } | undefined
  for (const c of p.categories) {
    const id = p.picks[c.id]
    const it = id ? p.itemsByCategory.get(c.id)?.find((i) => i.id === id) : undefined
    if (it) {
      piece = { url: blobUrl(it.image), name: it.name }
      break
    }
  }

  return (
    <section className="view outfit-view">
      <Hero
        name={p.name}
        intro={p.intro}
        paused={p.introPaused}
        onIntroEnd={p.onIntroEnd}
        piece={piece}
        actions={
          <>
            <button className="icon-btn" onClick={p.onSave} disabled={total === 0} aria-label="Save outfit">
              <Heart {...I} />
            </button>
            <button className="icon-btn dark" onClick={() => p.onAdd(p.categories[0]?.id)} aria-label="Add item">
              <Plus {...I} />
            </button>
          </>
        }
        cta={
          total === 0 ? null : (
            <>
              <button className="btn cta" onClick={p.onShuffle}>
                <Shuffle size={17} strokeWidth={2} aria-hidden="true" /> Shuffle
              </button>
              <button className="link-btn" onClick={p.onPalette}>
                <Palette size={16} strokeWidth={1.75} aria-hidden="true" /> Match colors
              </button>
            </>
          )
        }
      />

      <Ticker
        items={[
          p.forecast ? `${Math.round(p.forecast.current.temp)}° ${SKY_EN[skyOf(p.forecast.current.code)]} in ${p.forecast.place.name}` : 'Good taste',
          p.yearColor ? `Color of the year: ${p.yearColor.name}` : 'Dress the weather',
          total === 1 ? '1 piece in your wardrobe' : `${total} pieces in your wardrobe`,
        ]}
      />

      <div className="home-row">
        <WeatherChip forecast={p.forecast} onClick={p.onOpenWeather} />
        {p.yearColor && (
          <button className="chip-btn" onClick={p.onOpenYearColor} aria-label={`Color of the year: ${p.yearColor.name}`}>
            <span className="year-dot" style={{ background: p.yearColor.hex }} />
            <span>{p.yearColor.year}</span>
          </button>
        )}
        <div className="segment mini">
          <button className={p.mode === 'armadio' ? 'active' : ''} onClick={() => p.onMode('armadio')}>
            Everyday
          </button>
          <button className={p.mode === 'sport' ? 'active' : ''} onClick={() => p.onMode('sport')}>
            Sport
          </button>
        </div>
      </div>

      {total === 0 ? (
        <div className="empty first">
          <h2>{p.mode === 'sport' ? 'No sport pieces yet' : 'Start with one piece'}</h2>
          <p>Photograph a top, jeans or shoes on any background. FitOut cuts it out for you.</p>
          <button className="btn primary" onClick={() => p.onAdd(p.categories[0]?.id)}>
            <Plus size={18} strokeWidth={1.75} /> Add a piece
          </button>
        </div>
      ) : (
        <div className="bands">
          {p.categories.map((c) => (
            <SwipeBand
              key={c.id}
              category={c}
              items={p.itemsByCategory.get(c.id) ?? []}
              selectedId={p.picks[c.id] ?? null}
              onChange={(id) => p.onPick(c.id, id)}
              onEmptyClick={() => p.onAdd(c.id)}
              onTap={p.onOpenItem}
            />
          ))}
        </div>
      )}
    </section>
  )
}
