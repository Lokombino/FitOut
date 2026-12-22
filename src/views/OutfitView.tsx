import { Heart, Palette, Plus, Shuffle } from 'lucide-react'
import type { Category, Item } from '../db'
import type { Mode } from '../App'
import { SwipeBand } from '../components/SwipeBand'
import { PageHead } from '../components/PageHead'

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
  mode: Mode
  onMode: (m: Mode) => void
  onPalette: () => void
}

const I = { size: 20, strokeWidth: 1.75 }

export function OutfitView(p: Props) {
  const total = p.categories.reduce((s, c) => s + (p.itemsByCategory.get(c.id)?.length ?? 0), 0)

  return (
    <section className="view outfit-view">
      <PageHead title="Outfit" sub="Swipe each row until it clicks">
        <div className="segment">
          <button className={p.mode === 'armadio' ? 'active' : ''} onClick={() => p.onMode('armadio')}>
            Everyday
          </button>
          <button className={p.mode === 'sport' ? 'active' : ''} onClick={() => p.onMode('sport')}>
            Sport
          </button>
        </div>
        <div className="page-head-actions">
          <button className="icon-btn" onClick={p.onShuffle} disabled={total === 0} aria-label="Random outfit">
            <Shuffle {...I} />
          </button>
          <button className="icon-btn" onClick={p.onPalette} disabled={total === 0} aria-label="Outfit from palette">
            <Palette {...I} />
          </button>
          <button className="icon-btn dark" onClick={p.onSave} disabled={total === 0} aria-label="Save outfit">
            <Heart {...I} />
          </button>
        </div>
      </PageHead>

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
