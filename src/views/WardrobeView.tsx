import { useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus } from 'lucide-react'
import { typeById } from '../taxonomy'
import { colorName } from '../color'
import type { Category, Item, Section } from '../db'
import { blobUrl } from '../image'
import { Sheet } from '../components/Sheet'
import { ConfirmButton } from '../components/ConfirmButton'
import { PageHead } from '../components/PageHead'
import type { Scene } from '../components/PosterArt'

interface Props {
  section: Section
  categories: Category[]
  itemsByCategory: Map<string, Item[]>
  onAdd: (categoryId: string) => void
  onOpenItem: (item: Item) => void
  onAddCategory: (name: string) => void
  onRenameCategory: (id: string, name: string) => void
  onMoveCategory: (id: string, dir: -1 | 1) => void
  onDeleteCategory: (id: string) => void
  onToggleHidden: (c: Category) => void
  switcher: ReactNode
}

const PLACEHOLDER: Record<Section, string> = {
  armadio: 'e.g. Jackets, Bags, Dresses',
  sport: 'e.g. Sports bras, Leggings',
  portagioie: 'e.g. Watches, Brooches, Hair clips',
}

const TITLE: Record<Section, string> = { armadio: 'Wardrobe', sport: 'Sport', portagioie: 'Jewelry' }
const SCENE: Record<Section, Scene> = { armadio: 'rail', sport: 'orbit', portagioie: 'moon' }

function pieces(categories: Category[], items: Map<string, Item[]>) {
  const n = categories.reduce((s, c) => s + (items.get(c.id)?.length ?? 0), 0)
  return n === 1 ? '1 piece' : `${n} pieces`
}

export function WardrobeView(p: Props) {
  const [editCat, setEditCat] = useState<Category | null>(null)
  const [newCat, setNewCat] = useState<string | null>(null)
  const [filter, setFilter] = useState<string | null>(null)

  // tipi presenti, per filtrare (es. Maglioni 3 · Jeans 2)
  const typeCounts = new Map<string, number>()
  for (const c of p.categories) for (const it of p.itemsByCategory.get(c.id) ?? []) {
    if (it.type) typeCounts.set(it.type, (typeCounts.get(it.type) ?? 0) + 1)
  }

  return (
    <section className="view wardrobe-view">
      <PageHead scene={SCENE[p.section]} title={TITLE[p.section]} sub={pieces(p.categories, p.itemsByCategory)}>
        {p.switcher}
      </PageHead>

      <div className="scroll">
        {typeCounts.size > 1 && (
          <div className="chips filter-chips">
            {[...typeCounts].map(([id, n]) => (
              <button key={id} className={`chip ${filter === id ? 'active' : ''}`} onClick={() => setFilter(filter === id ? null : id)}>
                {typeById.get(id)?.label ?? id} <small>{n}</small>
              </button>
            ))}
          </div>
        )}
        {p.categories.map((c, i) => {
          const all = p.itemsByCategory.get(c.id) ?? []
          const items = filter ? all.filter((it) => it.type === filter) : all
          if (filter && items.length === 0) return null
          return (
            <div key={c.id} className="cat">
              <div className="cat-head">
                <h3>
                  {c.name} <small>{items.length}</small>
                  {c.hidden && <EyeOff size={13} strokeWidth={1.75} className="muted-icon" />}
                </h3>
                <div className="cat-actions">
                  <button className="icon-btn sm" onClick={() => p.onMoveCategory(c.id, -1)} disabled={i === 0} aria-label="Move up">
                    <ArrowUp size={16} strokeWidth={1.75} />
                  </button>
                  <button
                    className="icon-btn sm"
                    onClick={() => p.onMoveCategory(c.id, 1)}
                    disabled={i === p.categories.length - 1}
                    aria-label="Move down"
                  >
                    <ArrowDown size={16} strokeWidth={1.75} />
                  </button>
                  <button className="icon-btn sm" onClick={() => setEditCat(c)} aria-label="Edit category">
                    <Pencil size={15} strokeWidth={1.75} />
                  </button>
                </div>
              </div>
              <div className="card-grid">
                {items.map((it) => {
                  const type = it.type ? typeById.get(it.type)?.label : undefined
                  const title = it.name || type || c.name
                  const sub = it.name ? (type ?? c.name) : it.color ? colorName(it.color) : ''
                  return (
                    <button key={it.id} className="card" onClick={() => p.onOpenItem(it)}>
                      <span className="card-photo">
                        <img src={blobUrl(it.image)} alt={title} />
                      </span>
                      <span className="card-info">
                        <span className="card-text">
                          <b>{title}</b>
                          {sub && <small>{sub}</small>}
                        </span>
                        {it.color && <span className="card-dot" style={{ background: it.color }} />}
                      </span>
                    </button>
                  )
                })}
                <button className="card add" onClick={() => p.onAdd(c.id)} aria-label={`Add to ${c.name}`}>
                  <span className="card-photo">
                    <Plus size={24} strokeWidth={1.5} />
                  </span>
                </button>
              </div>
            </div>
          )
        })}

        <div className="new-cat">
          {newCat === null ? (
            <button className="btn" onClick={() => setNewCat('')}>
              <Plus size={16} strokeWidth={1.75} /> Category
            </button>
          ) : (
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault()
                if (newCat.trim()) p.onAddCategory(newCat.trim())
                setNewCat(null)
              }}
            >
              <input className="input" autoFocus placeholder={PLACEHOLDER[p.section]} value={newCat} onChange={(e) => setNewCat(e.target.value)} />
              <button className="btn primary">OK</button>
            </form>
          )}
        </div>
      </div>

      {editCat && (
        <CategorySheet
          category={editCat}
          count={p.itemsByCategory.get(editCat.id)?.length ?? 0}
          onClose={() => setEditCat(null)}
          onRename={(name) => {
            p.onRenameCategory(editCat.id, name)
            setEditCat(null)
          }}
          onDelete={() => {
            p.onDeleteCategory(editCat.id)
            setEditCat(null)
          }}
          onToggleHidden={
            p.section !== 'portagioie'
              ? () => {
                  p.onToggleHidden(editCat)
                  setEditCat(null)
                }
              : undefined
          }
        />
      )}
    </section>
  )
}

function CategorySheet({
  category,
  count,
  onClose,
  onRename,
  onDelete,
  onToggleHidden,
}: {
  category: Category
  count: number
  onClose: () => void
  onRename: (name: string) => void
  onDelete: () => void
  onToggleHidden?: () => void
}) {
  const [name, setName] = useState(category.name)
  return (
    <Sheet title="Category" onClose={onClose}>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) onRename(name.trim())
        }}
      >
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn primary">Save</button>
      </form>
      {onToggleHidden && (
        <button className="btn" onClick={onToggleHidden}>
          {category.hidden ? <Eye size={16} strokeWidth={1.75} /> : <EyeOff size={16} strokeWidth={1.75} />}
          {category.hidden ? 'Show on home' : 'Hide from home'}
        </button>
      )}
      <ConfirmButton onConfirm={onDelete} confirmLabel={count ? `Delete ${count} too` : undefined}>
        Delete
      </ConfirmButton>
    </Sheet>
  )
}
