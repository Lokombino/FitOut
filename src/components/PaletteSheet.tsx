import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { PALETTES } from '../outfit'
import { Sheet } from './Sheet'

interface Props {
  yearColor?: { name: string; hex: string }
  onPick: (colors: string[]) => void
  onClose: () => void
}

function Strip({ colors }: { colors: string[] }) {
  return (
    <span className="strip">
      {colors.map((c, i) => (
        <span key={i} style={{ background: c }} />
      ))}
    </span>
  )
}

export function PaletteSheet({ yearColor, onPick, onClose }: Props) {
  const [custom, setCustom] = useState<string[]>(['#003049', '#fdf0d5'])
  const list = [
    ...(yearColor ? [{ name: yearColor.name, colors: [yearColor.hex, '#f7f6f2', '#1f2a44'] }] : []),
    ...PALETTES,
  ]
  const pick = (colors: string[]) => {
    onPick(colors)
    onClose()
  }

  return (
    <Sheet title="Palette" onClose={onClose}>
      <div className="palettes">
        {list.map((p) => (
          <button key={p.name} className="palette-pick" onClick={() => pick(p.colors)}>
            <Strip colors={p.colors} />
            <span>{p.name}</span>
          </button>
        ))}
      </div>

      <div className="custom-palette">
        {custom.map((c, i) => (
          <label key={i} className="custom-swatch" style={{ background: c }}>
            <input type="color" value={c} onChange={(e) => setCustom(custom.map((x, j) => (j === i ? e.target.value : x)))} />
            {custom.length > 1 && (
              <button
                className="custom-remove"
                onClick={(e) => {
                  e.preventDefault()
                  setCustom(custom.filter((_, j) => j !== i))
                }}
                aria-label="Remove color"
              >
                <X size={12} strokeWidth={2} />
              </button>
            )}
          </label>
        ))}
        {custom.length < 4 && (
          <button className="custom-swatch add" onClick={() => setCustom([...custom, '#c1121f'])} aria-label="Add color">
            <Plus size={18} strokeWidth={1.5} />
          </button>
        )}
        <span style={{ flex: 1 }} />
        <button className="btn primary" onClick={() => pick(custom)}>
          Create
        </button>
      </div>
    </Sheet>
  )
}
