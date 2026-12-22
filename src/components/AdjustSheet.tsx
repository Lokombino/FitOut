import { useEffect, useRef, useState } from 'react'
import { Check, Contrast, Droplet, RotateCcw, Sun, Thermometer, Wand2 } from 'lucide-react'
import { applyAdjust, autoAdjust, blobUrl, NO_ADJUST, type Adjust } from '../image'
import { Sheet } from './Sheet'

interface Props {
  /** immagine di partenza, senza regolazioni */
  source: Blob
  initial?: Adjust
  onSave: (image: Blob, adjust: Adjust) => Promise<void>
  onClose: () => void
}

const SLIDERS: { key: keyof Adjust; Icon: typeof Sun; label: string }[] = [
  { key: 'light', Icon: Sun, label: 'Light' },
  { key: 'contrast', Icon: Contrast, label: 'Contrast' },
  { key: 'saturation', Icon: Droplet, label: 'Saturation' },
  { key: 'warmth', Icon: Thermometer, label: 'Warmth' },
]

export function AdjustSheet({ source, initial, onSave, onClose }: Props) {
  const [adj, setAdj] = useState<Adjust>(initial ?? NO_ADJUST)
  const [preview, setPreview] = useState<string>(blobUrl(source))
  const [saving, setSaving] = useState(false)
  const job = useRef(0)

  // anteprima piccola, ricalcolata a ogni movimento (l'ultima vince)
  useEffect(() => {
    const id = ++job.current
    const t = window.setTimeout(async () => {
      const b = await applyAdjust(source, adj, 520)
      if (id !== job.current) return
      setPreview((old) => {
        if (old.startsWith('blob:') && old !== blobUrl(source)) URL.revokeObjectURL(old)
        return URL.createObjectURL(b)
      })
    }, 40)
    return () => window.clearTimeout(t)
  }, [source, adj])

  return (
    <Sheet title="Adjust" onClose={onClose}>
      <div className="preview checker">
        <img src={preview} alt="" />
      </div>
      <div className="sliders">
        {SLIDERS.map(({ key, Icon, label }) => (
          <label key={key} className="slider" aria-label={label}>
            <Icon size={18} strokeWidth={1.75} />
            <input
              type="range"
              min={-1}
              max={1}
              step={0.01}
              value={adj[key]}
              onChange={(e) => setAdj({ ...adj, [key]: Number(e.target.value) })}
              onDoubleClick={() => setAdj({ ...adj, [key]: 0 })}
            />
          </label>
        ))}
      </div>
      <div className="row">
        <button className="icon-btn" onClick={() => setAdj(NO_ADJUST)} aria-label="Reset">
          <RotateCcw size={18} strokeWidth={1.75} />
        </button>
        <button className="btn" onClick={async () => setAdj(await autoAdjust(source))}>
          <Wand2 size={16} strokeWidth={1.75} /> Auto
        </button>
        <span style={{ flex: 1 }} />
        <button
          className="btn primary"
          disabled={saving}
          onClick={async () => {
            setSaving(true)
            await onSave(await applyAdjust(source, adj), adj)
            setSaving(false)
            onClose()
          }}
        >
          <Check size={16} strokeWidth={2} /> Save
        </button>
      </div>
    </Sheet>
  )
}
