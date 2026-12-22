import { useEffect, useState } from 'react'

const HOLD_MS = 700 // ante chiuse, con il nome
const OPEN_MS = 950 // le ante si aprono sul look di oggi

function greeting(d = new Date()) {
  const h = d.getHours()
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

/** Apertura: l'armadio chiuso (lo stesso blu dello splash di Android) si apre in 3D sull'outfit di oggi. Un tocco salta. */
export function Opening({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const t1 = window.setTimeout(() => setOpen(true), reduce ? 0 : HOLD_MS)
    const t2 = window.setTimeout(onDone, reduce ? 200 : HOLD_MS + OPEN_MS)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [onDone])

  return (
    <div className={`opening${open ? ' open' : ''}`} aria-hidden="true" onPointerDown={() => setOpen(true)}>
      <div className="door left">
        <span className="door-word">Fit</span>
        <i className="door-handle" />
      </div>
      <div className="door right">
        <span className="door-word">Out</span>
        <i className="door-handle" />
      </div>
      <p className="opening-hello">{greeting()}</p>
    </div>
  )
}
