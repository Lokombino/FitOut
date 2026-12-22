import { useEffect, useState, type ReactNode } from 'react'
import { PosterArt, SCENE_BG, type Scene } from './PosterArt'

const HOLD_MS = 1300 // poster a tutto schermo con il nome dell'app
const SHRINK_MS = 800 // diventa l'intestazione della home

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

function hello(d = new Date()) {
  const h = d.getHours()
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

interface Props {
  scene: Scene
  name: string
  /** apertura: parte a tutto schermo e si stringe */
  intro: boolean
  /** l'apertura aspetta (es. la presentazione del primo avvio è ancora sopra) */
  paused: boolean
  onIntroEnd: () => void
  actions: ReactNode
}

/** Intestazione poster della home: la scena del giorno, il saluto per nome, le azioni. */
export function Hero({ scene, name, intro, paused, onIntroEnd, actions }: Props) {
  const [full, setFull] = useState(intro)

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

  return (
    <header className={`hero${full ? ' full' : ''}`} style={{ background: SCENE_BG[scene] }} onPointerDown={() => full && !paused && setFull(false)}>
      <PosterArt scene={scene} className={full ? 'animate' : ''} />
      <div className="hero-top">{actions}</div>
      <div className="hero-word" aria-hidden="true">
        <span>FitOut</span>
        <small>{hello()}</small>
      </div>
      <div className="hero-text">
        <h1 className="hero-title">{name ? `Hey, ${name}.` : "Hey there."}</h1>
        <p className="hero-sub">{DAY.format(new Date())}</p>
      </div>
    </header>
  )
}
