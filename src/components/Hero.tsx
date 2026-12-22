import { useEffect, useState, type ReactNode } from 'react'

const HOLD_MS = 1300 // copertina a tutto schermo
const SHRINK_MS = 800 // diventa l'intestazione della home

const WEEKDAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long' })
const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })

interface Props {
  name: string
  /** apertura: parte a tutto schermo e si stringe */
  intro: boolean
  /** l'apertura aspetta (es. la presentazione del primo avvio è ancora sopra) */
  paused: boolean
  onIntroEnd: () => void
  /** icone in alto a destra */
  actions: ReactNode
  /** il pulsante principale, in basso a sinistra */
  cta: ReactNode
  /** il capo scelto ora: sta davanti al nome gigante */
  piece?: { url: string; name: string }
}

/** Copertina della home, come una rivista di moda: il suo nome enorme, il capo ritagliato davanti. */
export function Hero({ name, intro, paused, onIntroEnd, actions, cta, piece }: Props) {
  const [full, setFull] = useState(intro)
  const [now] = useState(() => new Date())

  useEffect(() => {
    if (!intro || paused) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const t1 = window.setTimeout(() => setFull(false), reduce ? 0 : HOLD_MS)
    const t2 = window.setTimeout(onIntroEnd, reduce ? 0 : HOLD_MS + SHRINK_MS)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [intro, paused, onIntroEnd])

  const word = name || 'FitOut'
  return (
    <header className={`hero editorial${full ? ' full' : ''}${piece ? '' : ' bare'}`} onPointerDown={() => full && !paused && setFull(false)}>
      <div className="hero-top">
        <span className="ed-logo" aria-hidden="true">FitOut</span>
        {actions}
      </div>
      <h1 className="ed-kicker">
        {name ? `Hey ${name},` : 'Hey there,'}
        <br />
        what are we
        <br />
        wearing today?
      </h1>
      {/* la parola sta dietro, il capo davanti la copre */}
      <div className="ed-word" aria-hidden="true" style={{ fontSize: `calc(min(100vw, 520px) * ${(1.42 / Math.max(5, word.length)).toFixed(3)})` }}>
        {word}
      </div>
      {piece && <img key={piece.url} className="ed-piece" src={piece.url} alt={piece.name} />}
      <div className="ed-cta">{cta}</div>
      <p className="ed-date">
        {WEEKDAY.format(now)}
        <br />
        {DAY.format(now)}
      </p>
    </header>
  )
}
