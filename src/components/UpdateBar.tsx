import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'
import { checkUpdate, installUpdate, onForeground, type Update } from '../update'

type State = { kind: 'ready' } | { kind: 'downloading'; p: number } | { kind: 'permission' } | { kind: 'error' }

/** Barra sopra le schede quando c'è una versione nuova: un tocco la scarica e apre l'installer. */
export function UpdateBar() {
  const [update, setUpdate] = useState<Update | null>(null)
  const [state, setState] = useState<State>({ kind: 'ready' })
  const [hidden, setHidden] = useState<number | null>(null)

  useEffect(
    () =>
      onForeground(() => {
        checkUpdate()
          .then((u) => u && setUpdate(u))
          .catch(() => {}) // offline: si riprova al prossimo avvio
      }),
    [],
  )

  if (!update || hidden === update.build) return null

  async function go(u: Update) {
    setState({ kind: 'downloading', p: 0 })
    try {
      const r = await installUpdate(u, (p) => setState({ kind: 'downloading', p }))
      setState({ kind: r === 'permission' ? 'permission' : 'ready' })
    } catch {
      setState({ kind: 'error' })
    }
  }

  const text = {
    ready: `FitOut ${update.version} is ready`,
    downloading: `Downloading… ${state.kind === 'downloading' ? Math.round(state.p * 100) : 0}%`,
    permission: 'Allow FitOut to install updates, then tap Update again',
    error: 'The download stopped. Check the connection and tap Update again',
  }[state.kind]

  return (
    <div className="update-bar" role="status" aria-live="polite">
      <span>{text}</span>
      <button className="btn primary" disabled={state.kind === 'downloading'} onClick={() => void go(update)}>
        <Download size={16} strokeWidth={1.75} aria-hidden="true" /> Update
      </button>
      <button className="icon-btn" aria-label="Not now" onClick={() => setHidden(update.build)}>
        <X size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  )
}
