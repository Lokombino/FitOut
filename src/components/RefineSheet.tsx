import { useEffect, useRef, useState } from 'react'
import { Brush, Eraser, Undo2, Wand2 } from 'lucide-react'
import { Sheet } from './Sheet'
import { canvasToBlob } from '../image'

/**
 * Ritocco del ritaglio, con gli strumenti classici dei programmi di grafica (come in Krita):
 * - gomma: toglie dove passi il dito
 * - pennello: ripristina la foto originale dove era stata tolta per errore
 * - bacchetta magica (algoritmo di alkasm/magicwand, MIT): tocchi un punto e prende la zona contigua (4 vicini) dei
 *   pixel il cui colore sta, canale per canale, entro la tolleranza dal colore del punto toccato ("intervallo fisso":
 *   si confronta col seme, non col vicino, così una sfumatura non si porta via tutto). Due modi, come Alt e Maiusc
 *   in magicwand: Remove toglie la zona, Add la rimette (es. una bretella che l'AI ha tolto).
 * Lavora su foto e ritaglio a piena dimensione, allineati pixel per pixel.
 */

type Tool = 'erase' | 'restore' | 'wand'
type WandMode = 'remove' | 'add'

interface Props {
  input: Blob
  raw: Blob
  onDone: (raw: Blob) => void
  onClose: () => void
}

async function pixels(blob: Blob) {
  const bmp = await createImageBitmap(blob)
  const c = document.createElement('canvas')
  c.width = bmp.width
  c.height = bmp.height
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bmp, 0, 0)
  bmp.close()
  return ctx.getImageData(0, 0, c.width, c.height)
}

export function RefineSheet({ input, raw, onDone, onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const photo = useRef<ImageData | null>(null)
  const alpha = useRef<Uint8ClampedArray | null>(null)
  const history = useRef<Uint8ClampedArray[]>([])
  const last = useRef<{ x: number; y: number } | null>(null)
  const frame = useRef(0)
  const [tool, setTool] = useState<Tool>('erase')
  const [size, setSize] = useState(4) // % del lato corto
  const [tolerance, setTolerance] = useState(32) // per canale, su 255 (il default di magicwand)
  const [wandMode, setWandMode] = useState<WandMode>('remove')
  const [ready, setReady] = useState(false)
  const [undoable, setUndoable] = useState(0)

  useEffect(() => {
    let alive = true
    void (async () => {
      const [p, r] = await Promise.all([pixels(input), pixels(raw)])
      if (!alive) return
      // il ritaglio può avere una misura diversa (non dovrebbe): lo riporto a quella della foto
      let rd = r
      if (r.width !== p.width || r.height !== p.height) {
        const c = document.createElement('canvas')
        c.width = p.width
        c.height = p.height
        const ctx = c.getContext('2d', { willReadFrequently: true })!
        ctx.drawImage(await createImageBitmap(raw), 0, 0, p.width, p.height)
        rd = ctx.getImageData(0, 0, p.width, p.height)
      }
      const a = new Uint8ClampedArray(p.width * p.height)
      for (let i = 0; i < a.length; i++) a[i] = rd.data[i * 4 + 3]
      photo.current = p
      alpha.current = a
      const cv = canvasRef.current!
      cv.width = p.width
      cv.height = p.height
      draw()
      setReady(true)
    })()
    return () => {
      alive = false
      cancelAnimationFrame(frame.current)
    }
  }, [input, raw])

  function composite() {
    const p = photo.current!, a = alpha.current!
    const out = new ImageData(p.width, p.height)
    const d = out.data, s = p.data
    for (let i = 0, j = 0; i < a.length; i++, j += 4) {
      d[j] = s[j]
      d[j + 1] = s[j + 1]
      d[j + 2] = s[j + 2]
      d[j + 3] = a[i]
    }
    return out
  }

  function draw() {
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const cv = canvasRef.current
      if (cv && photo.current) cv.getContext('2d')!.putImageData(composite(), 0, 0)
    })
  }

  function snapshot() {
    history.current.push(alpha.current!.slice())
    if (history.current.length > 15) history.current.shift()
    setUndoable(history.current.length)
  }

  function undo() {
    const prev = history.current.pop()
    if (!prev) return
    alpha.current = prev
    setUndoable(history.current.length)
    draw()
  }

  const toImage = (e: React.PointerEvent) => {
    const cv = canvasRef.current!
    const r = cv.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * cv.width, y: ((e.clientY - r.top) / r.height) * cv.height }
  }

  /** Un tocco di pennello: bordo morbido, come un pennello a durezza media. */
  function dab(cx: number, cy: number) {
    const p = photo.current!, a = alpha.current!
    const w = p.width, h = p.height
    const r = (Math.min(w, h) * size) / 100
    const soft = r * 0.35
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r))
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h - 1, Math.ceil(cy + r))
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x - cx, y - cy)
        if (d > r) continue
        const f = Math.min(1, (r - d) / soft)
        const i = y * w + x
        if (tool === 'erase') a[i] = Math.min(a[i], (1 - f) * 255)
        else a[i] = Math.max(a[i], f * 255)
      }
    }
  }

  function stroke(to: { x: number; y: number }) {
    const from = last.current ?? to
    const r = (Math.min(photo.current!.width, photo.current!.height) * size) / 100
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (r / 3)))
    for (let k = 1; k <= steps; k++) dab(from.x + ((to.x - from.x) * k) / steps, from.y + ((to.y - from.y) * k) / steps)
    last.current = to
    draw()
  }

  /** Bacchetta magica: riempimento contiguo a intervallo fisso, come cv.floodFill con FLOODFILL_FIXED_RANGE. */
  function wand(sx: number, sy: number) {
    const p = photo.current!, a = alpha.current!
    const w = p.width, h = p.height, d = p.data
    const x = Math.round(sx), y = Math.round(sy)
    if (x < 0 || y < 0 || x >= w || y >= h) return
    const s = (y * w + x) * 4
    const r0 = d[s], g0 = d[s + 1], b0 = d[s + 2]
    const value = wandMode === 'add' ? 255 : 0
    const seen = new Uint8Array(w * h)
    const queue = new Int32Array(w * h)
    let head = 0, tail = 0
    queue[tail++] = y * w + x
    seen[y * w + x] = 1
    while (head < tail) {
      const i = queue[head++]
      a[i] = value
      const px = i % w, py = (i - px) / w
      const next = [px > 0 ? i - 1 : -1, px < w - 1 ? i + 1 : -1, py > 0 ? i - w : -1, py < h - 1 ? i + w : -1]
      for (const n of next) {
        if (n < 0 || seen[n]) continue
        seen[n] = 1
        const j = n * 4
        if (Math.abs(d[j] - r0) <= tolerance && Math.abs(d[j + 1] - g0) <= tolerance && Math.abs(d[j + 2] - b0) <= tolerance) queue[tail++] = n
      }
    }
    draw()
  }

  async function done() {
    const c = document.createElement('canvas')
    c.width = photo.current!.width
    c.height = photo.current!.height
    c.getContext('2d')!.putImageData(composite(), 0, 0)
    onDone(await canvasToBlob(c, 'image/png'))
  }

  const TOOLS: [Tool, typeof Eraser, string][] = [
    ['erase', Eraser, 'Erase'],
    ['restore', Brush, 'Restore'],
    ['wand', Wand2, 'Magic wand'],
  ]

  return (
    <Sheet title="Refine" onClose={onClose}>
      <div className="refine-stage">
        <canvas
          ref={canvasRef}
          className="refine-canvas"
          onPointerDown={(e) => {
            if (!ready) return
            e.currentTarget.setPointerCapture(e.pointerId)
            snapshot()
            const pt = toImage(e)
            if (tool === 'wand') wand(pt.x, pt.y)
            else {
              last.current = null
              stroke(pt)
            }
          }}
          onPointerMove={(e) => {
            if (!ready || tool === 'wand' || !e.currentTarget.hasPointerCapture(e.pointerId)) return
            stroke(toImage(e))
          }}
          onPointerUp={() => (last.current = null)}
        />
      </div>

      <div className="refine-tools">
        {TOOLS.map(([id, Icon, label]) => (
          <button key={id} className={`icon-btn ${tool === id ? 'dark' : ''}`} onClick={() => setTool(id)} aria-label={label}>
            <Icon size={18} strokeWidth={1.75} />
          </button>
        ))}
        <span style={{ flex: 1 }} />
        <button className="icon-btn" onClick={undo} disabled={!undoable} aria-label="Undo">
          <Undo2 size={18} strokeWidth={1.75} />
        </button>
      </div>

      {tool === 'wand' ? (
        <>
          <div className="segment refine-mode" role="group" aria-label="Magic wand mode">
            <button className={wandMode === 'remove' ? 'active' : ''} onClick={() => setWandMode('remove')}>
              Remove
            </button>
            <button className={wandMode === 'add' ? 'active' : ''} onClick={() => setWandMode('add')}>
              Add
            </button>
          </div>
          <label className="slider">
            <span>Tolerance</span>
            <input type="range" min={4} max={96} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} />
          </label>
        </>
      ) : (
        <label className="slider">
          <span>Size</span>
          <input type="range" min={1} max={12} step={0.5} value={size} onChange={(e) => setSize(Number(e.target.value))} />
        </label>
      )}

      <button className="btn primary" onClick={done} disabled={!ready}>
        Done
      </button>
    </Sheet>
  )
}
