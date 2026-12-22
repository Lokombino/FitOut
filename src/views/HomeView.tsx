import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import type { Item } from '../db'
import { blobUrl } from '../image'
import type { Forecast } from '../weather'
import { WeatherChip } from '../components/Weather'
import { typeById } from '../taxonomy'

const WEEKDAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long' })
const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })
const AUTO_MS = 3800 // ogni quanto il carosello passa al capo dopo
const PAUSE_MS = 9000 // dopo un tocco, il carosello aspetta prima di ripartire

interface Props {
  name: string
  items: Item[]
  forecast: Forecast | null
  onOpenWeather: () => void
  onOpenItem: (item: Item) => void
  onAdd: () => void
}

/**
 * Home a copertina: il suo nome enorme resta fermo, davanti scorrono i suoi capi ritagliati.
 * Gli outfit si compongono nella scheda centrale, non qui.
 */
export function HomeView({ name, items, forecast, onOpenWeather, onOpenItem, onAdd }: Props) {
  const track = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const [now] = useState(() => new Date())
  const pausedUntil = useRef(0)
  const word = name || 'FitOut'

  // scorre da solo, ma si ferma se lei sta toccando o se il sistema chiede meno movimento
  useEffect(() => {
    if (items.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => {
      const el = track.current
      if (!el || Date.now() < pausedUntil.current || document.hidden) return
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % items.length
      el.scrollTo({ left: next * el.clientWidth, behavior: next === 0 ? 'auto' : 'smooth' })
    }, AUTO_MS)
    return () => window.clearInterval(id)
  }, [items.length])

  const current = items[Math.min(index, items.length - 1)]

  return (
    <section className="view home-view">
      <header className="cover">
        <div className="cover-top">
          <span className="ed-logo" aria-hidden="true">
            FitOut
          </span>
          <WeatherChip forecast={forecast} onClick={onOpenWeather} />
          <button className="icon-btn dark" onClick={onAdd} aria-label="Add item">
            <Plus size={20} strokeWidth={1.75} />
          </button>
        </div>
        <h1 className="ed-kicker">
          {name ? `Hey ${name},` : 'Hey there,'}
          <br />
          what are we
          <br />
          wearing today?
        </h1>

        {/* la parola sta ferma dietro; davanti scorre il carosello */}
        <div
          className="ed-word"
          aria-hidden="true"
          style={{ fontSize: `calc(min(100vw, 520px) * ${(1.62 / Math.max(5, word.length)).toFixed(3)})` }}
        >
          {word}
        </div>

        {items.length > 0 ? (
          <div
            ref={track}
            className="cover-track"
            aria-label="Your pieces"
            onPointerDown={() => (pausedUntil.current = Date.now() + PAUSE_MS)}
            onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          >
            {items.map((it, i) => (
              <button key={it.id} className="cover-slide" onClick={() => onOpenItem(it)} aria-label={it.name || (it.type && typeById.get(it.type)?.label) || 'Open piece'}>
                <img src={blobUrl(it.image)} alt="" loading={i < 3 ? 'eager' : 'lazy'} decoding="async" draggable={false} />
              </button>
            ))}
          </div>
        ) : (
          <button className="btn cta cover-add" onClick={onAdd}>
            <Plus size={17} strokeWidth={2} aria-hidden="true" /> Add your first piece
          </button>
        )}

        <div className="cover-foot">
          {current && (
            <p className="cover-name">
              <span>{current.name || (current.type && typeById.get(current.type)?.label) || 'Piece'}</span>
              <small>
                {index + 1} / {items.length}
              </small>
            </p>
          )}
          <p className="ed-date">
            {WEEKDAY.format(now)}
            <br />
            {DAY.format(now)}
          </p>
        </div>
      </header>
    </section>
  )
}
