import type { Category, Item, Outfit } from '../db'
import { blobUrl } from '../image'
import { roleOf, type Role } from '../outfit'

/**
 * Outfit composto "flat lay" su fondo bianco: capo sopra e pantaloni al centro,
 * giacca, borsa e scarpe a destra, gioielli a sinistra.
 */

interface Box { left: number; top: number; w: number; h: number }

const SLOTS: Record<Exclude<Role, 'extra'>, Box> = {
  top: { left: 20, top: 3, w: 46, h: 32 },
  bottom: { left: 17, top: 35, w: 52, h: 62 },
  dress: { left: 16, top: 4, w: 54, h: 92 },
  outer: { left: 62, top: 3, w: 37, h: 36 },
  bag: { left: 66, top: 42, w: 31, h: 25 },
  shoes: { left: 64, top: 71, w: 34, h: 26 },
}
const FREE: Box[] = [SLOTS.outer, SLOTS.bag, SLOTS.shoes]
const JEWEL_SLOTS: Box[] = [
  { left: 2, top: 36, w: 18, h: 16 },
  { left: 2, top: 54, w: 18, h: 16 },
  { left: 2, top: 14, w: 18, h: 16 },
  { left: 2, top: 72, w: 18, h: 16 },
]

interface Props {
  outfit: Pick<Outfit, 'picks' | 'jewels'>
  categories: Category[]
  itemsById: Map<string, Item>
}

export function Collage({ outfit, categories, itemsById }: Props) {
  const placed: { item: Item; box: Box }[] = []
  const used = new Set<Box>()
  const extras: Item[] = []

  categories.forEach((c, i) => {
    const id = outfit.picks[c.id]
    const item = id ? itemsById.get(id) : undefined
    if (!item) return
    const role = roleOf(c, i)
    const slot = role === 'extra' ? undefined : SLOTS[role]
    if (slot && !used.has(slot)) {
      used.add(slot)
      placed.push({ item, box: slot })
    } else extras.push(item)
  })
  for (const item of extras) {
    const free = FREE.find((b) => !used.has(b))
    if (!free) break
    used.add(free)
    placed.push({ item, box: free })
  }
  ;(outfit.jewels ?? [])
    .map((id) => itemsById.get(id))
    .filter((j): j is Item => !!j)
    .slice(0, JEWEL_SLOTS.length)
    .forEach((item, i) => placed.push({ item, box: JEWEL_SLOTS[i] }))

  return (
    <div className="collage">
      {placed.map(({ item, box }) => (
        <img
          key={item.id}
          src={blobUrl(item.image)}
          alt={item.name}
          style={{ left: `${box.left}%`, top: `${box.top}%`, width: `${box.w}%`, height: `${box.h}%` }}
        />
      ))}
    </div>
  )
}
