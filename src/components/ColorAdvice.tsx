import { adviseFor, closeItems, type Metal, type Suggestion } from '../color'
import type { Item } from '../db'
import { blobUrl } from '../image'

function Swatches({ list }: { list: Suggestion[] }) {
  return (
    <div className="swatches">
      {list.map((s) => (
        <div key={s.name} className="swatch">
          <span className="swatch-dot" style={{ background: s.hex }} />
          <span>{s.name}</span>
        </div>
      ))}
    </div>
  )
}

export function Thumbs({ items, onOpen }: { items: Item[]; onOpen?: (i: Item) => void }) {
  if (!items.length) return null
  return (
    <div className="thumbs">
      {items.map((i) => (
        <button key={i.id} className="thumb checker" onClick={() => onOpen?.(i)} title={i.name}>
          <img src={blobUrl(i.image)} alt={i.name} />
        </button>
      ))}
    </div>
  )
}

const METAL_COLOR: Record<Metal, string> = {
  oro: '#c9a033',
  argento: '#a8acb3',
  'oro rosa': '#c98f7a',
  altro: '#669bbc',
}

const METAL_LABEL: Record<Metal, string> = { oro: 'gold', argento: 'silver', 'oro rosa': 'rose gold', altro: 'other' }

export function MetalBadge({ metal }: { metal: Metal }) {
  return (
    <span className="metal">
      <span className="metal-dot" style={{ background: METAL_COLOR[metal] }} />
      {METAL_LABEL[metal]}
    </span>
  )
}

interface Props {
  hex: string
  yearColor?: string
  wardrobe: Item[]
  jewelry: Item[]
  excludeId?: string
  onOpenItem?: (i: Item) => void
}

/** Abbinamenti con la regola 60·30·10. */
export function ColorAdvice({ hex, yearColor, wardrobe, jewelry, excludeId, onOpenItem }: Props) {
  const a = adviseFor(hex, yearColor)
  // niente capi della stessa categoria (una t-shirt non si abbina a un'altra t-shirt)
  const self = wardrobe.find((i) => i.id === excludeId)
  const others = wardrobe.filter((i) => i.id !== excludeId && i.categoryId !== self?.categoryId)
  const togetherItems = closeItems(others, a.together.map((s) => s.hex))
  const accentItems = closeItems(others, a.accent.map((s) => s.hex))
  const jewels = jewelry.filter((j) => j.metal && a.metals.includes(j.metal)).slice(0, 8)
  const [m, t, d] = a.recipe

  return (
    <div className="advice">
      <div className="recipe">
        <div className="recipe-bar">
          <span style={{ background: m.hex, flexGrow: 60 }} />
          <span style={{ background: t.hex, flexGrow: 30 }} />
          <span style={{ background: d.hex, flexGrow: 10 }} />
        </div>
        <div className="recipe-legend">
          <span style={{ flexGrow: 60 }}>{m.name}</span>
          <span style={{ flexGrow: 30 }}>{t.name}</span>
          <span style={{ flexGrow: 10 }}>{d.name}</span>
        </div>
      </div>

      <div className="advice-block">
        <h4>
          Together <small>30%</small>
        </h4>
        <Swatches list={a.together} />
        <Thumbs items={togetherItems} onOpen={onOpenItem} />
      </div>

      <div className="advice-block">
        <h4>
          Detail only <small>10%</small>
        </h4>
        <Swatches list={a.accent} />
        <Thumbs items={accentItems} onOpen={onOpenItem} />
      </div>

      <div className="advice-block">
        <h4>Jewelry</h4>
        <div className="row wrap">
          {a.metals.map((mt) => (
            <MetalBadge key={mt} metal={mt} />
          ))}
        </div>
        <Thumbs items={jewels} onOpen={onOpenItem} />
      </div>
    </div>
  )
}
