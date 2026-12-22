import { useRef, useState, type ReactNode } from 'react'
import { Camera, Image, Sparkles, Trash2 } from 'lucide-react'
import { newId, type Look } from '../db'
import { autoCorrectCanvas, blobUrl, cutOut, loadPhoto } from '../image'
import { expectedMs, LoadBar, rememberMs } from '../components/LoadBar'
import { isoDate } from '../weather'
import { Sheet } from '../components/Sheet'
import { ConfirmButton } from '../components/ConfirmButton'
import { PageHead } from '../components/PageHead'

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const LONG = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const fmt = (iso: string, f = DATE) => f.format(new Date(iso + 'T12:00'))

interface Props {
  looks: Look[]
  switcher: ReactNode
  onSave: (look: Look) => Promise<void>
  onDelete: (id: string) => void
}

/** Prepara una foto del Runway: colori sistemati in automatico, poi ritaglio della persona. */
async function prepareLook(file: Blob, onLabel: (s: string, percent?: number) => void) {
  onLabel('Fixing colors…')
  // una sola decodifica: la correzione e il ritaglio lavorano sullo stesso canvas
  const photo = await loadPhoto(file)
  autoCorrectCanvas(photo)
  return cutOut(photo, (s) => (s.kind === 'download' ? onLabel('Downloading the cutout model', s.percent) : onLabel('Cutting out…')), 1400, false)
}

export function RunwayView({ looks, switcher, onSave, onDelete }: Props) {
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<Look | null>(null)

  return (
    <section className="view">
      <PageHead title="Runway" sub="Photos of you wearing them">
        {switcher}
        <div className="page-head-actions">
          <button className="icon-btn dark" onClick={() => setAdding(true)} aria-label="New look">
            <Camera size={20} strokeWidth={1.75} />
          </button>
        </div>
      </PageHead>
      <div className="scroll">
        {looks.length === 0 ? (
          <div className="empty">
            <Sparkles size={32} strokeWidth={1.25} />
          </div>
        ) : (
          <div className="runway">
            {looks.map((l) => (
              <button key={l.id} className="look" onClick={() => setOpen(l)}>
                <img src={blobUrl(l.image)} alt="" />
                <span className="look-date">{fmt(l.date)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {adding && <AddLookSheet onClose={() => setAdding(false)} onSave={onSave} />}
      {open && (
        <Sheet title={fmt(open.date, LONG)} onClose={() => setOpen(null)}>
          <div className="look-full">
            <img src={blobUrl(open.image)} alt="" />
          </div>
          <ConfirmButton
            onConfirm={() => {
              onDelete(open.id)
              setOpen(null)
            }}
          >
            <Trash2 size={16} strokeWidth={1.75} /> Delete
          </ConfirmButton>
        </Sheet>
      )}
    </section>
  )
}

export function AddLookSheet({ onClose, onSave }: { onClose: () => void; onSave: (l: Look) => Promise<void> }) {
  const [label, setLabel] = useState<{ label: string; percent?: number } | null>(null)
  const [result, setResult] = useState<Blob | null>(null)
  const [error, setError] = useState(false)
  const [date, setDate] = useState(isoDate())
  const camRef = useRef<HTMLInputElement>(null)
  const galRef = useRef<HTMLInputElement>(null)

  async function handle(file?: File) {
    if (!file) return
    setError(false)
    setLabel({ label: 'Opening photo…' })
    const t = performance.now()
    let downloaded = false
    try {
      const look = await prepareLook(file, (label, percent) => {
        if (percent != null) downloaded = true
        setLabel({ label, percent })
      })
      if (!downloaded) rememberMs('look', performance.now() - t)
      setResult(look)
    } catch (e) {
      console.error(e)
      setError(true)
    }
    setLabel(null)
  }

  return (
    <Sheet title="Runway" onClose={onClose}>
      <input ref={camRef} type="file" accept="image/*" capture="user" hidden onChange={(e) => handle(e.target.files?.[0])} />
      <input ref={galRef} type="file" accept="image/*" hidden onChange={(e) => handle(e.target.files?.[0])} />
      {label !== null ? (
        <div className="working">
          <LoadBar label={label.label} percent={label.percent} expectMs={expectedMs('look', 9000)} />
        </div>
      ) : result ? (
        <>
          <div className="look-full">
            <img src={blobUrl(result)} alt="" />
          </div>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <div className="row">
            <button className="btn" onClick={() => setResult(null)}>
              Retake
            </button>
            <span style={{ flex: 1 }} />
            <button
              className="btn primary"
              onClick={async () => {
                await onSave({ id: newId(), image: result, date, createdAt: Date.now() })
                onClose()
              }}
            >
              Save
            </button>
          </div>
        </>
      ) : (
        <div className="pick">
          {error && <p className="error">Cutout failed.</p>}
          <button className="btn primary big" onClick={() => camRef.current?.click()}>
            <Camera size={20} strokeWidth={1.75} /> Take photo
          </button>
          <button className="btn big" onClick={() => galRef.current?.click()}>
            <Image size={20} strokeWidth={1.75} /> Gallery
          </button>
        </div>
      )}
    </Sheet>
  )
}
