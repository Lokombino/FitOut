import { useState } from 'react'
import { Pencil, Shirt, SlidersHorizontal } from 'lucide-react'
import { colorName, metalFor, type Metal } from '../color'
import { sectionOf, type Category, type Item } from '../db'
import { blobUrl, type Adjust } from '../image'
import { TYPES } from '../taxonomy'
import { AdjustSheet } from './AdjustSheet'
import { Sheet } from './Sheet'
import { ConfirmButton } from './ConfirmButton'
import { ColorAdvice, MetalBadge, Thumbs } from './ColorAdvice'

const METALS: Metal[] = ['oro', 'argento', 'oro rosa', 'altro']

interface Props {
  item: Item
  categories: Category[]
  wardrobe: Item[]
  jewelry: Item[]
  yearColor?: string
  onClose: () => void
  onUpdate: (it: Item) => void
  onDelete: () => void
  onWear: () => void
  onOpenItem: (it: Item) => void
  onAdjust: (image: Blob, adjust: Adjust) => Promise<void>
}

export function ItemSheet({ item, categories, wardrobe, jewelry, yearColor, onClose, onUpdate, onDelete, onWear, onOpenItem, onAdjust }: Props) {
  const [name, setName] = useState(item.name)
  const [adjusting, setAdjusting] = useState(false)
  const category = categories.find((c) => c.id === item.categoryId)
  const isJewel = category ? sectionOf(category) === 'portagioie' : false
  const sameSection = categories.filter((c) => (sectionOf(c) === 'portagioie') === isJewel)
  const swatches = item.palette ?? []
  // stessi nomi uniti (es. due toni di "rosso"), percentuali sommate
  const mergedSwatches: { hex: string; name: string; share: number }[] = []
  const total = swatches.reduce((t, x) => t + x.share, 0) || 1
  for (const raw of swatches) {
    const sw = { ...raw, share: raw.share / total }
    const n = colorName(sw.hex)
    const twin = mergedSwatches.find((m) => m.name === n)
    if (twin) twin.share += sw.share
    else mergedSwatches.push({ hex: sw.hex, name: n, share: sw.share })
  }

  // per un gioiello: i capi dell'armadio che chiedono il suo metallo
  const matchingClothes = isJewel && item.metal && item.metal !== 'altro'
    ? wardrobe.filter((w) => w.color && metalFor(w.color).includes(item.metal!)).slice(0, 12)
    : []

  return (
    <Sheet key={item.id} title={item.name || category?.name || 'Item'} onClose={onClose}>
      <div className="preview checker">
        <img src={blobUrl(item.image)} alt={item.name} />
        <button className="icon-btn preview-btn" onClick={() => setAdjusting(true)} aria-label="Adjust light and color">
          <SlidersHorizontal size={18} strokeWidth={1.75} />
        </button>
      </div>

      <input
        className="input"
        placeholder="Name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => name !== item.name && onUpdate({ ...item, name: name.trim() })}
      />

      <div className="row">
        <select
          className="input"
          value={item.type ?? ''}
          onChange={(e) => onUpdate({ ...item, type: e.target.value || undefined })}
          aria-label="Type"
        >
          <option value="">Type</option>
          {TYPES.filter((t) => t.section === (isJewel ? 'portagioie' : 'armadio')).map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <div className="chips">
        {sameSection.map((c) => (
          <button
            key={c.id}
            className={`chip ${c.id === item.categoryId ? 'active' : ''}`}
            onClick={() => onUpdate({ ...item, categoryId: c.id })}
          >
            {c.name}
          </button>
        ))}
      </div>

      {isJewel ? (
        <div className="advice-block">
          <h4>Metal</h4>
          <div className="chips">
            {METALS.map((m) => (
              <button key={m} className={`chip ${item.metal === m ? 'active' : ''}`} onClick={() => onUpdate({ ...item, metal: m })}>
                <MetalBadge metal={m} />
              </button>
            ))}
          </div>
          {matchingClothes.length > 0 && (
            <>
              <h4>Goes with</h4>
              <Thumbs items={matchingClothes} onOpen={onOpenItem} />
            </>
          )}
        </div>
      ) : (
        <>
          <div className="advice-block">
            <h4>
              Color <span className="color-name">{item.color ? colorName(item.color) : '…'}</span>
            </h4>
            <div className="palette-bar">
              {swatches.map((s) => (
                <span key={s.hex} style={{ background: s.hex, flexGrow: s.share }} />
              ))}
            </div>
            <div className="palette-list">
              {mergedSwatches.map((s) => (
                <button
                  key={s.hex}
                  className={`palette-row ${s.hex === item.color ? 'active' : ''}`}
                  onClick={() => onUpdate({ ...item, color: s.hex })}
                >
                  <span className="sq" style={{ background: s.hex }} />
                  <span className="palette-name">{s.name}</span>
                  <span className="palette-pct">{Math.round(s.share * 100)}%</span>
                </button>
              ))}
              <label className="palette-row custom">
                <input type="color" value={item.color ?? '#888888'} onChange={(e) => onUpdate({ ...item, color: e.target.value })} />
                <Pencil size={14} strokeWidth={1.75} />
                <span className="palette-name">Other color</span>
              </label>
            </div>
          </div>
          {item.color && (
            <ColorAdvice
              hex={item.color}
              yearColor={yearColor}
              wardrobe={wardrobe}
              jewelry={jewelry}
              excludeId={item.id}
              onOpenItem={onOpenItem}
            />
          )}
        </>
      )}

      <div className="row">
        <ConfirmButton onConfirm={onDelete}>Delete</ConfirmButton>
        {!isJewel && (
          <button className="btn primary" onClick={onWear}>
            <Shirt size={18} strokeWidth={1.75} /> Wear
          </button>
        )}
      </div>
      {adjusting && (
        <AdjustSheet
          source={item.source ?? item.image}
          initial={item.adjust}
          onSave={onAdjust}
          onClose={() => setAdjusting(false)}
        />
      )}
    </Sheet>
  )
}
