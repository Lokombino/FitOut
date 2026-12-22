import { useState } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import type { Item, Outfit } from '../db'
import { facets, isEmpty, NO_FILTER, type OutfitFilter } from '../outfitSearch'
import { STYLES } from '../styles'
import { typeById } from '../taxonomy'

interface Props {
  outfits: Outfit[]
  itemsById: Map<string, Item>
  value: OutfitFilter
  onChange: (f: OutfitFilter) => void
}

/** ogni stile ha la sua tessera: sfondo e testo dalla palette atelier */
const MOOD: Record<string, [string, string]> = {
  Casual: ['#ebd9d2', '#2b2130'],
  'Smart casual': ['#c9d0c4', '#2b2130'],
  Elegant: ['#2b2130', '#f3f1ee'],
  Work: ['#6b4462', '#f3f1ee'],
  Party: ['#a94b57', '#f3f1ee'],
  Date: ['#7a2e3a', '#f3f1ee'],
  Cozy: ['#e4cfa9', '#2b2130'],
  Sporty: ['#8c9a87', '#f3f1ee'],
  Travel: ['#ddd3c8', '#2b2130'],
  Beach: ['#efe0c4', '#2b2130'],
}

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

/** Stili sempre a portata di tocco; colori e capi nel pannello avanzato. */
export function OutfitFilters({ outfits, itemsById, value: f, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const fc = facets(outfits, itemsById)
  const used = new Map(fc.styles)
  const styles = [...STYLES.filter((s) => used.has(s)), ...[...used.keys()].filter((s) => !(STYLES as readonly string[]).includes(s))]
  const advanced = f.colors.length + f.types.length

  return (
    <div className="filters">
      <div className="search-row">
        <label className="search-box">
          <Search size={16} strokeWidth={1.75} />
          <input placeholder="Search outfits…" value={f.text} onChange={(e) => onChange({ ...f, text: e.target.value })} />
        </label>
        <button className={`icon-btn ${open || advanced ? 'dark' : ''}`} onClick={() => setOpen(!open)} aria-label="Filters">
          <SlidersHorizontal size={18} strokeWidth={1.75} />
          {advanced > 0 && <span className="count-badge">{advanced}</span>}
        </button>
        {!isEmpty(f) && (
          <button className="icon-btn" onClick={() => onChange(NO_FILTER)} aria-label="Clear filters">
            <X size={18} strokeWidth={1.75} />
          </button>
        )}
      </div>

      {styles.length > 0 && (
        <div className="moods scroll-x">
          {styles.map((s) => (
            <button
              key={s}
              className={`chip mood ${f.styles.includes(s) ? 'active' : ''}`}
              style={MOOD[s] ? { background: MOOD[s][0], color: MOOD[s][1] } : undefined}
              aria-pressed={f.styles.includes(s)}
              onClick={() => onChange({ ...f, styles: toggle(f.styles, s) })}
            >
              <span>{s}</span>
              <small>{used.get(s)}</small>
            </button>
          ))}
        </div>
      )}

      {open && (
        <div className="filter-panel">
          {fc.colors.length > 0 && (
            <>
              <h4>Colors</h4>
              <div className="chips">
                {fc.colors.map(([name, { hex }]) => (
                  <button
                    key={name}
                    className={`chip color-chip ${f.colors.includes(name) ? 'active' : ''}`}
                    onClick={() => onChange({ ...f, colors: toggle(f.colors, name) })}
                  >
                    <span className="chip-dot" style={{ background: hex }} />
                    {name}
                  </button>
                ))}
              </div>
            </>
          )}
          {fc.types.length > 0 && (
            <>
              <h4>With</h4>
              <div className="chips">
                {fc.types.map(([id, n]) => (
                  <button key={id} className={`chip ${f.types.includes(id) ? 'active' : ''}`} onClick={() => onChange({ ...f, types: toggle(f.types, id) })}>
                    {typeById.get(id)?.label ?? id} <small>{n}</small>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
