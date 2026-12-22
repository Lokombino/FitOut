import { useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { PosterArt, type Scene } from './PosterArt'

const PAGES: { scene: Scene; title: string; text: string }[] = [
  { scene: 'hills', title: 'Snap a piece.', text: 'Photograph any piece of clothing. FitOut cuts it out right on your phone.' },
  { scene: 'orbit', title: 'Swipe a look.', text: 'Every row is a rail. Swipe tops, bottoms and shoes until the outfit clicks.' },
  { scene: 'cloud', title: 'Plan the week.', text: 'Tag the looks you love and put them on the calendar, with the weather beside them.' },
]

/** Presentazione del primo avvio: tre poster e il nome, per salutarla nella home. */
export function Onboarding({ onDone }: { onDone: (name: string) => void }) {
  const [page, setPage] = useState(0)
  const [name, setName] = useState('')
  const track = useRef<HTMLDivElement>(null)
  const last = PAGES.length

  function go(i: number) {
    const el = track.current
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' })
  }

  return (
    <div className="onboarding" role="dialog" aria-modal="true" aria-label="Welcome to FitOut">
      <div
        ref={track}
        className="ob-track"
        onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      >
        {PAGES.map((p, i) => (
          <section key={p.title} className="ob-page" aria-hidden={page !== i}>
            <PosterArt scene={p.scene} className={page === i ? 'animate' : ''} />
            <div className="ob-panel">
              <h2 className="ob-title">{p.title}</h2>
              <p>{p.text}</p>
            </div>
          </section>
        ))}
        <section className="ob-page" aria-hidden={page !== last}>
          <PosterArt scene="sun" className={page === last ? 'animate' : ''} />
          <form
            className="ob-panel"
            onSubmit={(e) => {
              e.preventDefault()
              onDone(name.trim())
            }}
          >
            <h2 className="ob-title">What's your name?</h2>
            <p>FitOut will greet you with it every morning.</p>
            <input
              className="input"
              name="name"
              autoComplete="given-name"
              placeholder="Your name…"
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </form>
        </section>
      </div>

      <footer className="ob-foot">
        <div className="ob-dots" aria-hidden="true">
          {[...PAGES, null].map((_, i) => (
            <i key={i} className={i === page ? 'on' : ''} />
          ))}
        </div>
        {page < last ? (
          <>
            <button className="btn ghost" onClick={() => go(last)}>
              Skip
            </button>
            <button className="btn primary ob-next" onClick={() => go(page + 1)}>
              Next <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </>
        ) : (
          <button className="btn primary ob-next" onClick={() => onDone(name.trim())}>
            Open my wardrobe <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </footer>
    </div>
  )
}
