import { useEffect, useRef, useState } from 'react'
import { Camera, Image, SlidersHorizontal, Wand2 } from 'lucide-react'
import { typeSection, type Section } from '../db'
import { applyAdjust, blobUrl, NO_ADJUST, trimTransparent, type Adjust } from '../image'
import { processPhoto, warmUp } from '../pipeline'
import { expectedMs, LoadBar, rememberMs } from './LoadBar'
import { RefineSheet } from './RefineSheet'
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
  | { step: 'pick'; error?: string }
  | { step: 'working'; label: string; percent?: number }
  | {
      step: 'review'
      original: Blob
      cutout: Blob | null
      adjusted: Blob | null
      adjust: Adjust | null
      /** foto e ritaglio a piena dimensione, per Refine */
      full: { input: Blob; raw: Blob } | null
      /** null = il riconoscimento sta ancora lavorando */
      guesses: string[] | null
      error?: string
      /** il ritaglio sta ancora lavorando: la foto è già sullo schermo, con la barra */
      pending?: { label: string; percent?: number }
    }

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
  const [refining, setRefining] = useState(false)
  const run = useRef(0)
  const typeTouched = useRef(false)

  // mentre lei inquadra, carico già ritaglio e riconoscimento
  useEffect(() => warmUp(), [])
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const sectionTypes = TYPES.filter((t) => t.section === typeSection(section))

  async function handleFile(file: File | undefined) {
    if (!file) return
    const me = ++run.current
    typeTouched.current = false
    setTypeId(null)
    setState({ step: 'working', label: 'Opening photo…' })
    // durata dalla foto sullo schermo al ritaglio pronto: la impara per far avanzare la barra (senza i download)
    let shownAt = 0
    let downloaded = false
    try {
      const r = await processPhoto(
        file,
        section,
        (label, percent) => {
          if (me !== run.current) return
          if (percent != null) downloaded = true
          setState((st) =>
            st.step === 'review' ? (st.pending ? { ...st, pending: { label, percent } } : st) : { step: 'working', label, percent },
          )
        },
        (original) => {
          if (me !== run.current) return
          shownAt = performance.now()
          // la revisione si apre subito con la foto: lei può già scrivere il nome
          setState({ step: 'review', original, cutout: null, adjusted: null, adjust: null, full: null, guesses: null, pending: { label: 'Cutting out…' } })
        },
      )
      if (me !== run.current) return
      if (r.cutout && shownAt && !downloaded) rememberMs('cutout', performance.now() - shownAt)
      setUseCutout(!!r.cutout)
      setState({
        step: 'review',
        original: r.original,
        cutout: r.cutout,
        adjusted: r.adjusted,
        adjust: r.adjust,
        full: r.full,
        guesses: null,
        error: r.cutout ? undefined : navigator.onLine === false ? 'Internet is needed for the first cutout.' : 'Cutout failed.',
      })
      // il tipo arriva dopo: la revisione è già sullo schermo
      void r.guesses.then((g) => {
        if (me !== run.current) return
        setState((st) => (st.step === 'review' ? { ...st, guesses: g.slice(0, 3) } : st))
        if (!typeTouched.current) setTypeId(g[0] ?? null)
      })
    } catch (e) {
      // la foto non si è potuta leggere: lo dico, invece di tornare in silenzio alla scelta
      console.error('fitout: photo', e)
      if (me === run.current) setState({ step: 'pick', error: "This photo couldn't be opened. Try another one." })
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
      run.current++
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
          {state.error && (
            <p className="error" role="alert">
              {state.error}
            </p>
          )}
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
          <LoadBar label={state.label} percent={state.percent} expectMs={600} />
        </div>
      )}

      {state.step === 'review' && shown && (
        <div className={`review${state.pending ? '' : ' ready'}`}>
          <div className={`preview checker${state.pending ? ' scanning' : ''}`}>
            <img src={blobUrl(shown)} alt="" />
            {state.pending && <LoadBar label={state.pending.label} percent={state.pending.percent} expectMs={expectedMs('cutout', 8000)} />}
            {useCutout && state.cutout && (
              <div className="preview-actions">
                {state.full && (
                  <button className="icon-btn" onClick={() => setRefining(true)} aria-label="Refine cutout">
                    <Wand2 size={18} strokeWidth={1.75} />
                  </button>
                )}
                <button className="icon-btn" onClick={() => setAdjusting(true)} aria-label="Adjust light and color">
                  <SlidersHorizontal size={18} strokeWidth={1.75} />
                </button>
              </div>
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
            {state.guesses === null && <span className="chip pending">…</span>}
            {(state.guesses ?? []).map((id) => (
              <button
                key={id}
                className={`chip ${typeId === id ? 'active' : ''}`}
                onClick={() => {
                  typeTouched.current = true
                  setTypeId(id)
                }}
              >
                {typeById.get(id)?.label}
              </button>
            ))}
            <select
              className={`chip select ${typeId && !(state.guesses ?? []).includes(typeId) ? 'active' : ''}`}
              value={typeId && !(state.guesses ?? []).includes(typeId) ? typeId : ''}
              onChange={(e) => {
                typeTouched.current = true
                setTypeId(e.target.value || null)
              }}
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
            <button
              className="btn"
              onClick={() => {
                run.current++
                setState({ step: 'pick' })
              }}
              disabled={saving}
            >
              Retake
            </button>
            <button className="btn" onClick={() => save(true)} disabled={saving || !!state.pending}>
              Save +1
            </button>
            <button className="btn primary" onClick={() => save(false)} disabled={saving || !!state.pending}>
              Save
            </button>
          </div>
        </div>
      )}

      {refining && state.step === 'review' && state.full && (
        <RefineSheet
          input={state.full.input}
          raw={state.full.raw}
          onClose={() => setRefining(false)}
          onDone={async (raw) => {
            setRefining(false)
            try {
              const cutout = await trimTransparent(raw)
              const adjust = state.adjust ?? NO_ADJUST
              const adjusted = adjust === NO_ADJUST ? cutout : await applyAdjust(cutout, adjust)
              setState((st) => (st.step === 'review' ? { ...st, cutout, adjusted, full: { input: st.full!.input, raw } } : st))
            } catch {
              /* ha cancellato tutto: resta il ritaglio di prima */
            }
          }}
        />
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
