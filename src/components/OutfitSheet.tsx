import { useState } from 'react'
import { CalendarPlus, Shirt } from 'lucide-react'
import type { Category, Item, Outfit } from '../db'
import { STYLES } from '../styles'
import { Collage } from './Collage'
import { Sheet } from './Sheet'
import { ConfirmButton } from './ConfirmButton'

interface Props {
  outfit: Outfit
  categories: Category[]
  itemsById: Map<string, Item>
  onTags: (tags: string[]) => void
  onWear: () => void
  onPlan: () => void
  onDelete: () => void
  onClose: () => void
}

/** Un outfit salvato: lo stile (o più stili) con cui catalogarlo, e cosa farne. */
export function OutfitSheet({ outfit, categories, itemsById, onTags, onWear, onPlan, onDelete, onClose }: Props) {
  const [tags, setTags] = useState(outfit.tags ?? [])
  const toggle = (t: string) => {
    const next = tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t]
    setTags(next)
    onTags(next)
  }
  return (
    <Sheet title="Outfit" onClose={onClose}>
      <div className="outfit-preview">
        <Collage outfit={outfit} categories={categories} itemsById={itemsById} />
      </div>
      <h4>Style</h4>
      <div className="chips">
        {STYLES.map((t) => (
          <button key={t} className={`chip ${tags.includes(t) ? 'active' : ''}`} onClick={() => toggle(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="row">
        <button className="btn primary grow" onClick={onWear}>
          <Shirt size={16} strokeWidth={1.75} /> Wear
        </button>
        <button className="btn grow" onClick={onPlan}>
          <CalendarPlus size={16} strokeWidth={1.75} /> Plan
        </button>
      </div>
      <ConfirmButton onConfirm={onDelete}>Delete</ConfirmButton>
    </Sheet>
  )
}
