import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import type { Category, Item } from '../db'
import { blobUrl } from '../image'

interface Props {
  category: Category
  items: Item[]
  selectedId: string | null
  onChange: (id: string | null) => void
  onEmptyClick: () => void
  /** tocco senza trascinare sul capo visibile */
  onTap: (item: Item) => void
}

const ANIM_MS = 220

/** Una fascia orizzontale: swipe a sinistra/destra per cambiare capo. Dopo l'ultimo c'è "nessuno". */
export function SwipeBand({ category, items, selectedId, onChange, onEmptyClick, onTap }: Props) {
  const options: (Item | null)[] = [...items, null]
  const n = options.length
  const found = items.findIndex((i) => i.id === selectedId)
  const index = found >= 0 ? found : n - 1

  const [dx, setDx] = useState(0)
  const [animating, setAnimating] = useState(false)
  const start = useRef<{ x: number; y: number } | null>(null)
  const widthRef = useRef(1)
  const bandRef = useRef<HTMLDivElement>(null)

  const at = (i: number) => options[((i % n) + n) % n]

  function go(dir: 1 | -1) {
    if (animating || n < 2) return
    const w = bandRef.current?.clientWidth ?? 300
    setAnimating(true)
    setDx(dir === 1 ? -w : w)
    window.setTimeout(() => {
      onChange(at(index + dir)?.id ?? null)
      setAnimating(false)
      setDx(0)
    }, ANIM_MS)
  }

  function onPointerDown(e: React.PointerEvent) {
    if (animating) return
    start.current = { x: e.clientX, y: e.clientY }
    widthRef.current = e.currentTarget.clientWidth
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!start.current) return
    setDx(e.clientX - start.current.x)
  }

  function onPointerUp() {
    if (!start.current) return
    start.current = null
    if (Math.abs(dx) < 6) {
      setDx(0)
      const cur = at(index)
      if (cur) onTap(cur)
      return
    }
    if (n < 2) return setDx(0)
    if (Math.abs(dx) > widthRef.current * 0.16) {
      go(dx < 0 ? 1 : -1)
    } else {
      setAnimating(true)
      setDx(0)
      window.setTimeout(() => setAnimating(false), ANIM_MS)
    }
  }

  const current = at(index)

  if (items.length === 0) {
    return (
      <div className="band band-empty" style={{ flexGrow: category.weight }}>
        <span className="band-label">{category.name}</span>
        <button className="band-add" onClick={onEmptyClick} aria-label={`Add ${category.name}`}>
          <Plus size={22} strokeWidth={1.5} />
        </button>
      </div>
    )
  }

  return (
    <div
      ref={bandRef}
      className="band"
      style={{ flexGrow: category.weight }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {[-1, 0, 1].map((offset) => {
        const opt = at(index + offset)
        return (
          <div
            key={offset}
            className="band-slot"
            style={{
              transform: `translateX(calc(${offset * 100}% + ${dx}px))`,
              transition: animating ? `transform ${ANIM_MS}ms ease-out` : 'none',
            }}
          >
            {opt ? (
              <img src={blobUrl(opt.image)} alt={opt.name} draggable={false} />
            ) : (
              <span className="band-none" />
            )}
          </div>
        )
      })}

      <span className="band-label">{category.name}</span>
      <span className="band-count">{current ? `${index + 1}/${items.length}` : '–'}</span>

      <button
        className="band-arrow left"
        aria-label="Previous"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => go(-1)}
      >
        <ChevronLeft size={18} strokeWidth={1.75} />
      </button>
      <button
        className="band-arrow right"
        aria-label="Next"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => go(1)}
      >
        <ChevronRight size={18} strokeWidth={1.75} />
      </button>
    </div>
  )
}
