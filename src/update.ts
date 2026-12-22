import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { App } from '@capacitor/app'

/** Plugin nativo in android/…/UpdaterPlugin.java */
interface UpdaterPlugin {
  canInstall(): Promise<{ value: boolean }>
  openInstallSettings(): Promise<void>
  install(o: { url: string }): Promise<void>
  addListener(e: 'progress', f: (p: { value: number }) => void): Promise<PluginListenerHandle>
}
const Updater = registerPlugin<UpdaterPlugin>('Updater')

/** Ultima release pubblicata dalla CI: tag v1.0.<build>, file FitOut.apk. Deve essere leggibile senza login. */
export const FEED = 'https://api.github.com/repos/Lokombino/FitOut/releases/latest'

export interface Update {
  version: string
  build: number
  url: string
}

interface Release {
  tag_name?: string
  assets?: { name: string; browser_download_url: string }[]
}

/** C'è una versione più nuova di quella installata? (solo nell'app Android) */
export async function checkUpdate(): Promise<Update | null> {
  if (!Capacitor.isNativePlatform()) return null
  const current = parseInt((await App.getInfo()).build, 10) || 0
  const r = await fetch(FEED, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' })
  if (!r.ok) return null
  const rel = (await r.json()) as Release
  const m = /^v(\d+\.\d+\.(\d+))$/.exec(rel.tag_name ?? '')
  if (!m) return null
  const build = Number(m[2])
  const apk = rel.assets?.find((a) => a.name === 'FitOut.apk')
  if (build <= current || !apk) return null
  return { version: m[1], build, url: apk.browser_download_url }
}

/** Scarica e apre l'installer. 'permission': manca il permesso, aperte le impostazioni. */
export async function installUpdate(u: Update, onProgress: (p: number) => void): Promise<'started' | 'permission'> {
  if (!(await Updater.canInstall()).value) {
    await Updater.openInstallSettings()
    return 'permission'
  }
  const h = await Updater.addListener('progress', (p) => onProgress(p.value))
  try {
    await Updater.install({ url: u.url })
  } finally {
    void h.remove()
  }
  return 'started'
}

/** Richiama `f` all'avvio e ogni volta che l'app torna in primo piano (al massimo una volta l'ora). */
export function onForeground(f: () => void): () => void {
  let last = 0
  const run = () => {
    if (Date.now() - last < 3_600_000) return
    last = Date.now()
    f()
  }
  run()
  if (!Capacitor.isNativePlatform()) return () => {}
  const h = App.addListener('resume', run)
  return () => void h.then((x) => x.remove())
}
