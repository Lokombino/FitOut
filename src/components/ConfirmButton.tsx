import { useEffect, useState, type ReactNode } from 'react'

/** Bottone distruttivo: il primo tocco chiede conferma, il secondo esegue. */
export function ConfirmButton({
  onConfirm,
  children,
  confirmLabel = 'Confirm',
}: {
  onConfirm: () => void
  children: ReactNode
  confirmLabel?: string
}) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = window.setTimeout(() => setArmed(false), 3000)
    return () => window.clearTimeout(t)
  }, [armed])
  return (
    <button className={`btn danger ${armed ? 'armed' : ''}`} onClick={() => (armed ? onConfirm() : setArmed(true))}>
      {armed ? confirmLabel : children}
    </button>
  )
}
