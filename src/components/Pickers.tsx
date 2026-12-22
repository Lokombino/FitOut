import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import type { Category, Item, Outfit } from '../db'
import { Sheet } from './Sheet'
import { OutfitFilters } from './OutfitFilters'
import { matches, NO_FILTER } from '../outfitSearch'
import { Collage } from './Collage'

export type Draft = Pick<Outfit, 'picks' | 'jewels'>

interface OutfitPickerProps {
  outfits: Outfit[]
  categories: Category[]
  itemsById: Map<string, Item>
  /** genera un nuovo outfit suggerito (adatto al meteo del giorno) */
  suggest: () => Draft
  onPick: (choice: { outfitId: string } | { draft: Draft }) => void
  onClose: () => void
}

export function OutfitPicker({ outfits, categories, itemsById, suggest, onPick, onClose }: OutfitPickerProps) {
  const [filter, setFilter] = useState(NO_FILTER)
  const [ideas, setIdeas] = useState<Draft[]>(() => [suggest(), suggest(), suggest(), suggest()])
  return (
    <Sheet title="Pick an outfit" onClose={onClose}>
      <div className="picker-head">
        <h4>Suggested</h4>
        <button className="icon-btn sm" onClick={() => setIdeas([suggest(), suggest(), suggest(), suggest()])} aria-label="More suggestions">
          <RefreshCw size={16} strokeWidth={1.75} />
        </button>
      </div>
      <div className="fav-grid">
        {ideas.map((d, i) => (
          <button key={i} className="fav" onClick={() => onPick({ draft: d })}>
            <Collage outfit={d} categories={categories} itemsById={itemsById} />
          </button>
        ))}
      </div>
      {outfits.length > 0 && (
        <>
          <h4 className="picker-title">Favorites</h4>
          <OutfitFilters outfits={outfits} itemsById={itemsById} value={filter} onChange={setFilter} />
          <div className="fav-grid">
            {outfits.filter((o) => matches(o, filter, itemsById, categories)).map((o) => (
              <button key={o.id} className="fav" onClick={() => onPick({ outfitId: o.id })}>
                <Collage outfit={o} categories={categories} itemsById={itemsById} />
              </button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  )
}
