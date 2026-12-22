import { useEffect, useRef } from 'react'

/**
 * Barra di caricamento. Con `percent` mostra il valore vero (download del modello); senza, avanza secondo la durata
 * attesa `expectMs` (il modello non dice a che punto è): lineare fino all'85 % al tempo atteso, poi rallenta e non
 * arriva mai in fondo da sola. Disegnata con requestAnimationFrame direttamente sullo stile: niente render di React
 * a ogni fotogramma.
 */
export function LoadBar({ label, percent, expectMs }: { label: string; percent?: number; expectMs: number }) {
  const fill = useRef<HTMLSpanElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  // stato dell'animazione tra un render e l'altro
  const anim = useRef({ start: performance.now(), shown: 0, determinate: false })

  useEffect(() => {
    const a = anim.current
    const determinate = percent != null
    // dopo il download (vero) la stima riparte da zero; tra due fasi stimate la curva continua
    if (a.determinate && !determinate) {
      a.start = performance.now()
      a.shown = 0
    }
    a.determinate = determinate
    let raf = 0
    const tick = () => {
      let p: number
      if (determinate) p = percent / 100
      else {
        const x = (performance.now() - a.start) / Math.max(500, expectMs)
        p = x < 1 ? 0.85 * x : 0.85 + 0.13 * (1 - Math.exp(-(x - 1) * 1.5))
      }
      // mai all'indietro
      a.shown = Math.max(a.shown, Math.min(1, p))
      if (fill.current) fill.current.style.transform = `scaleX(${a.shown.toFixed(4)})`
      bar.current?.setAttribute('aria-valuenow', String(Math.round(a.shown * 100)))
      if (!determinate) raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [percent, expectMs])

  return (
    <div className="loadbar" role="status">
      <p className="loadbar-label">
        <span>{label}</span>
        {percent != null && <span className="loadbar-pct">{percent}%</span>}
      </p>
      <div ref={bar} className="loadbar-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100}>
        <span ref={fill} className="loadbar-fill" />
      </div>
    </div>
  )
}

/** Quanto è durato di solito (millisecondi), imparato su questo telefono. */
export function expectedMs(key: string, fallback: number) {
  const v = Number(localStorage.getItem(`fitout.ms.${key}`))
  return Number.isFinite(v) && v > 0 ? v : fallback
}

/** Ricorda una durata (media con le precedenti, così una foto storta non sposta troppo la stima). */
export function rememberMs(key: string, ms: number) {
  const old = Number(localStorage.getItem(`fitout.ms.${key}`))
  const next = Number.isFinite(old) && old > 0 ? old * 0.6 + ms * 0.4 : ms
  localStorage.setItem(`fitout.ms.${key}`, String(Math.round(next)))
}
