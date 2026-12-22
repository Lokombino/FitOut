import { useRef, useState } from 'react'
import { Camera, Image, SlidersHorizontal } from 'lucide-react'
import { typeSection, type Section } from '../db'
import { blobUrl, type Adjust } from '../image'
import { processPhoto } from '../pipeline'
import { TYPES, typeById } from '../taxonomy'
import { Sheet } from './Sheet'
import { AdjustSheet } from './AdjustSheet'

export interface NewItem {
  /** immagine finale (ritagliata e regolata) */
  image: Blob
  /** ritaglio prima delle regolazioni */
  source?: Blob
  adjust?: Adjust
  typeId: string | null
  name: string
}

type Step =
  | { step: 'pick' }
  | { step: 'working'; label: string }
  | { step: 'review'; original: Blob; cutout: Blob | null; adjusted: Blob | null; adjust: Adjust | null; guesses: string[]; error?: string }

interface Props {
  section: Section
  onSave: (item: NewItem) => Promise<void>
  onClose: () => void
  title?: string
}

export function AddItemSheet({ section, onSave, onClose, title }: Props) {
  const [state, setState] = useState<Step>({ step: 'pick' })
  const [typeId, setTypeId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [useCutout, setUseCutout] = useState(true)
  const [saving, setSaving] = useState(false)
  const [adjusting, setAdjusting] = useState(false)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const sectionTypes = TYPES.filter((t) => t.section === typeSection(section))

  async function handleFile(file: File | undefined) {
    if (!file) return
    setState({ step: 'working', label: '' })
    try {
      const r = await processPhoto(file, section, (label) => setState({ step: 'working', label }))
      setUseCutout(!!r.cutout)
      setTypeId(r.guesses[0] ?? null)
      setState({
        step: 'review',
        ...r,
        guesses: r.guesses.slice(0, 3),
        error: r.cutout ? undefined : navigator.onLine === false ? 'Internet is needed for the first cutout.' : 'Cutout failed.',
      })
    } catch {
      setState({ step: 'pick' })
    }
  }

  async function save(again: boolean) {
    if (state.step !== 'review') return
    setSaving(true)
    const cut = useCutout && state.cutout
    await onSave({
      image: cut ? (state.adjusted ?? state.cutout!) : state.original,
      source: cut ? state.cutout! : undefined,
      adjust: cut ? (state.adjust ?? undefined) : undefined,
      typeId,
      name: name.trim(),
    })
    setSaving(false)
    if (again) {
      setName('')
      setState({ step: 'pick' })
      if (cameraRef.current) cameraRef.current.value = ''
      if (galleryRef.current) galleryRef.current.value = ''
    } else onClose()
  }

  const shown = state.step === 'review' ? (useCutout && state.cutout ? (state.adjusted ?? state.cutout) : state.original) : null

  return (
    <Sheet title={title ?? (section === 'portagioie' ? 'New jewelry' : section === 'sport' ? 'New sport item' : 'New item')} onClose={onClose}>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
      <input ref={galleryRef} type="file" accept="image/*" hidden onChange={(e) => handleFile(e.target.files?.[0])} />

      {state.step === 'pick' && (
        <div className="pick">
          <button className="btn primary big" onClick={() => cameraRef.current?.click()}>
            <Camera size={20} strokeWidth={1.75} /> Take photo
          </button>
          <button className="btn big" onClick={() => galleryRef.current?.click()}>
            <Image size={20} strokeWidth={1.75} /> Gallery
          </button>
        </div>
      )}

      {state.step === 'working' && (
        <div className="working">
          <div className="spinner" />
          <p>{state.label}</p>
        </div>
      )}

      {state.step === 'review' && shown && (
        <div className="review">
          <div className="preview checker">
            <img src={blobUrl(shown)} alt="" />
            {useCutout && state.cutout && (
              <button className="icon-btn preview-btn" onClick={() => setAdjusting(true)} aria-label="Adjust light and color">
                <SlidersHorizontal size={18} strokeWidth={1.75} />
              </button>
            )}
          </div>
          {state.error && <p className="error">{state.error}</p>}
          {state.cutout && (
            <div className="chips">
              <button className={`chip ${useCutout ? 'active' : ''}`} onClick={() => setUseCutout(true)}>
                Cutout
              </button>
              <button className={`chip ${!useCutout ? 'active' : ''}`} onClick={() => setUseCutout(false)}>
                Original
              </button>
            </div>
          )}
          <div className="chips">
            {state.guesses.map((id) => (
              <button key={id} className={`chip ${typeId === id ? 'active' : ''}`} onClick={() => setTypeId(id)}>
                {typeById.get(id)?.label}
              </button>
            ))}
            <select
              className={`chip select ${typeId && !state.guesses.includes(typeId) ? 'active' : ''}`}
              value={typeId && !state.guesses.includes(typeId) ? typeId : ''}
              onChange={(e) => setTypeId(e.target.value || null)}
            >
              <option value="">Other…</option>
              {sectionTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <input className="input" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="row">
            <button className="btn" onClick={() => setState({ step: 'pick' })} disabled={saving}>
              Retake
            </button>
            <button className="btn" onClick={() => save(true)} disabled={saving}>
              Save +1
            </button>
            <button className="btn primary" onClick={() => save(false)} disabled={saving}>
              Save
            </button>
          </div>
        </div>
      )}

      {adjusting && state.step === 'review' && state.cutout && (
        <AdjustSheet
          source={state.cutout}
          initial={state.adjust ?? undefined}
          onSave={async (adjusted, adjust) => setState({ ...state, adjusted, adjust })}
          onClose={() => setAdjusting(false)}
        />
      )}
    </Sheet>
  )
}
