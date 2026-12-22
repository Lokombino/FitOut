import { useState, type ReactNode } from 'react'
import { CalendarPlus, Heart, SearchX } from 'lucide-react'
import type { Category, Item, Outfit } from '../db'
import { Collage } from '../components/Collage'
import { OutfitFilters } from '../components/OutfitFilters'
import { matches, NO_FILTER } from '../outfitSearch'
import { PageHead } from '../components/PageHead'

interface Props {
  outfits: Outfit[]
  categories: Category[]
  itemsById: Map<string, Item>
  onOpen: (outfit: Outfit) => void
  onPlan: (outfit: Outfit) => void
  switcher: ReactNode
}

export function FavoritesView({ outfits, categories, itemsById, onOpen, onPlan, switcher }: Props) {
  const [filter, setFilter] = useState(NO_FILTER)
  const shown = outfits.filter((o) => matches(o, filter, itemsById, categories))
  return (
    <section className="view">
      <PageHead scene="sun" title="Looks" sub={outfits.length === 1 ? '1 saved look' : `${outfits.length} saved looks`}>
        {switcher}
      </PageHead>
      <div className="scroll">
        {outfits.length === 0 ? (
          <div className="empty">
            <Heart size={32} strokeWidth={1.25} />
          </div>
        ) : (
          <>
            <OutfitFilters outfits={outfits} itemsById={itemsById} value={filter} onChange={setFilter} />
            {shown.length === 0 ? (
              <div className="empty small">
                <SearchX size={28} strokeWidth={1.25} />
              </div>
            ) : (
              <div className="fav-grid">
                {shown.map((o) => (
                  <div key={o.id} className="fav-wrap">
                    <button className="fav" onClick={() => onOpen(o)}>
                      <Collage outfit={o} categories={categories} itemsById={itemsById} />
                      {o.tags && o.tags.length > 0 && <span className="fav-tags">{o.tags.join(', ')}</span>}
                    </button>
                    <button className="fav-badge" onClick={() => onPlan(o)} aria-label="Plan">
                      <CalendarPlus size={15} strokeWidth={1.75} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
