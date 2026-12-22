import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { pushBack } from '../back'

/** Pannello che sale dal basso. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  // tasto Indietro / Esc: chiude questo pannello (il più recente)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => pushBack(() => close.current()), [])
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <header className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} strokeWidth={1.75} />
          </button>
        </header>
        {children}
      </div>
    </div>
  )
}
