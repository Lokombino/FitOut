import { useState, type ReactNode } from 'react'
import { ExternalLink, Plus, Search, ShoppingBag, Trash2 } from 'lucide-react'
import { adviseFor, closeItems, colorName } from '../color'
import type { Item, WishItem } from '../db'
import { blobUrl } from '../image'
import { typeById } from '../taxonomy'
import { daysLeft } from '../wishlist'
import { Sheet } from '../components/Sheet'
import { Thumbs } from '../components/ColorAdvice'
import { ConfirmButton } from '../components/ConfirmButton'
import { PageHead } from '../components/PageHead'


const SHOPS = [
  { name: 'Google', url: (q: string) => `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(q)}` },
  { name: 'Zalando', url: (q: string) => `https://www.zalando.it/catalogo/?q=${encodeURIComponent(q)}` },
  { name: 'Vinted', url: (q: string) => `https://www.vinted.it/catalog?search_text=${encodeURIComponent(q)}` },
]

interface Props {
  wishes: WishItem[]
  wardrobe: Item[]
  switcher: ReactNode
  onAdd: () => void
  onUpdate: (w: WishItem) => void
  onDelete: (id: string) => void
  onBuy: (w: WishItem) => void
  onOpenItem: (i: Item) => void
}

export function WishlistView({ wishes, wardrobe, switcher, onAdd, onUpdate, onDelete, onBuy, onOpenItem }: Props) {
  const [tab, setTab] = useState<'wishlist' | 'bozza'>('wishlist')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const list = wishes.filter((w) => w.status === tab)
  const drafts = wishes.filter((w) => w.status === 'bozza').length
  const current = open ? wishes.find((w) => w.id === open) : undefined

  return (
    <section className="view">
      <PageHead scene="hills" title="Wishlist" sub="Wait two weeks before you buy">
        {switcher}
        <div className="page-head-actions">
          <button className="icon-btn dark" onClick={onAdd} aria-label="Add">
            <Plus size={20} strokeWidth={1.75} />
          </button>
        </div>
      </PageHead>
      <div className="scroll">
        <form className="search-row" onSubmit={(e) => e.preventDefault()}>
          <Search size={16} strokeWidth={1.75} />
          <input placeholder="Brand, item…" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        {q.trim() && (
          <div className="chips shop-chips">
            {SHOPS.map((s) => (
              <a key={s.name} className="chip" href={s.url(q.trim())} target="_blank" rel="noreferrer">
                {s.name} <ExternalLink size={12} strokeWidth={1.75} />
              </a>
            ))}
          </div>
        )}

        <div className="chips sub-tabs">
          <button className={`chip ${tab === 'wishlist' ? 'active' : ''}`} onClick={() => setTab('wishlist')}>
            Wishlist
          </button>
          <button className={`chip ${tab === 'bozza' ? 'active' : ''}`} onClick={() => setTab('bozza')}>
            Drafts {drafts > 0 && <small>{drafts}</small>}
          </button>
        </div>

        {list.length === 0 ? (
          <div className="empty small">
            <ShoppingBag size={28} strokeWidth={1.25} />
          </div>
        ) : (
          <div className="grid">
            {list.map((w) => (
              <button key={w.id} className="tile checker" onClick={() => setOpen(w.id)}>
                <img src={blobUrl(w.image)} alt={w.name} />
                {w.status === 'bozza' && <span className="tile-tag">{daysLeft(w)}d</span>}
                {w.brand && <span className="tile-brand">{w.brand}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {current && (
        <WishSheet
          key={current.id}
          wish={current}
          wishes={wishes}
          wardrobe={wardrobe}
          onClose={() => setOpen(null)}
          onUpdate={onUpdate}
          onDelete={() => {
            onDelete(current.id)
            setOpen(null)
          }}
          onBuy={() => {
            onBuy(current)
            setOpen(null)
          }}
          onOpenItem={onOpenItem}
          onOpenWish={(w) => setOpen(w.id)}
        />
      )}
    </section>
  )
}

function WishSheet({
  wish,
  wishes,
  wardrobe,
  onClose,
  onUpdate,
  onDelete,
  onBuy,
  onOpenItem,
  onOpenWish,
}: {
  wish: WishItem
  wishes: WishItem[]
  wardrobe: Item[]
  onClose: () => void
  onUpdate: (w: WishItem) => void
  onDelete: () => void
  onBuy: () => void
  onOpenItem: (i: Item) => void
  onOpenWish: (w: WishItem) => void
}) {
  const [f, setF] = useState({ brand: wish.brand, name: wish.name, price: wish.price, link: wish.link })
  const commit = () => {
    if (f.brand !== wish.brand || f.name !== wish.name || f.price !== wish.price || f.link !== wish.link) onUpdate({ ...wish, ...f })
  }
  const advice = wish.color ? adviseFor(wish.color) : null
  const hexes = advice ? [...advice.together, ...advice.accent].map((s) => s.hex) : []
  const withMine = advice ? closeItems(wardrobe, hexes, 10) : []
  const withWishes = advice ? closeItems(wishes.filter((w) => w.id !== wish.id && w.status === 'wishlist'), hexes, 10) : []
  const total = (wish.palette ?? []).reduce((t, x) => t + x.share, 0) || 1

  return (
    <Sheet title={wish.brand || (wish.type ? typeById.get(wish.type)?.label ?? '' : '') || 'Wish'} onClose={onClose}>
      <div className="preview checker">
        <img src={blobUrl(wish.image)} alt="" />
      </div>

      {wish.palette && (
        <div className="palette-bar">
          {wish.palette.map((s) => (
            <span key={s.hex} style={{ background: s.hex, flexGrow: s.share }} title={`${colorName(s.hex)} ${Math.round((s.share / total) * 100)}%`} />
          ))}
        </div>
      )}

      <div className="form-grid">
        <input className="input" placeholder="Brand" value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} onBlur={commit} />
        <input className="input" placeholder="Price" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} onBlur={commit} />
        <input className="input wide" placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} onBlur={commit} />
        <div className="row wide">
          <input className="input" placeholder="Link" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} onBlur={commit} />
          {/^https?:\/\//.test(f.link) && (
            <a className="icon-btn" href={f.link} target="_blank" rel="noreferrer" aria-label="Open link">
              <ExternalLink size={16} strokeWidth={1.75} />
            </a>
          )}
        </div>
      </div>

      {withMine.length > 0 && (
        <div className="advice-block">
          <h4>With what you own</h4>
          <Thumbs items={withMine} onOpen={onOpenItem} />
        </div>
      )}
      {withWishes.length > 0 && (
        <div className="advice-block">
          <h4>With other wishes</h4>
          <div className="thumbs">
            {withWishes.map((w) => (
              <button key={w.id} className="thumb checker" onClick={() => onOpenWish(w)}>
                <img src={blobUrl(w.image)} alt="" />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="row wrap">
        <ConfirmButton onConfirm={onDelete}>
          <Trash2 size={16} strokeWidth={1.75} />
        </ConfirmButton>
        <span style={{ flex: 1 }} />
        {wish.status === 'bozza' ? (
          <button className="btn primary" onClick={() => onUpdate({ ...wish, ...f, status: 'wishlist' })}>
            Save to wishlist
          </button>
        ) : (
          <button className="btn primary" onClick={onBuy}>
            <ShoppingBag size={16} strokeWidth={1.75} /> Bought
          </button>
        )}
      </div>
    </Sheet>
  )
}
