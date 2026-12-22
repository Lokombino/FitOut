// Controllo dentro la WebView dell'app Android, via Chrome DevTools Protocol sulla pagina
// (Playwright/puppeteer non si collegano a una WebView: niente "browser context").
// La pagina deve essere cross-origin isolated e il ritaglio deve riuscire. Tempi in test-results/android.json.
import fs from 'fs'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function findPage() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch('http://localhost:9222/json/list')).json()
      const p = list.find((t) => t.type === 'page' && t.url.startsWith('https://localhost'))
      if (p) return p
    } catch {
      /* WebView non ancora pronta */
    }
    await sleep(2000)
  }
  throw new Error('pagina FitOut non trovata nella WebView')
}

// La prima pagina viene sostituita: l'header COOP (isolamento) fa ricaricare FitOut in un nuovo processo,
// e il target DevTools cambia. Mi collego, e se la connessione cade all'avvio mi ricollego alla pagina nuova.
let target, ws
let seq = 0
const pending = new Map()
const pageErrors = []
const consoleErrors = []
let closed = null

async function connect() {
  target = await findPage()
  ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((res, rej) => {
    ws.onopen = res
    ws.onerror = rej
  })
  closed = null
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg)
      pending.delete(msg.id)
    } else if (msg.method === 'Runtime.consoleAPICalled') {
      const text = msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')
      console.log(`[page ${msg.params.type}] ${text.slice(0, 300)}`)
      if (msg.params.type === 'error') consoleErrors.push(text.slice(0, 500))
    } else if (msg.method === 'Runtime.exceptionThrown') {
      pageErrors.push(msg.params.exceptionDetails?.exception?.description ?? msg.params.exceptionDetails?.text)
    }
  }
  ws.onclose = (ev) => {
    closed = `WebView disconnessa (code ${ev.code}): la pagina è andata in crash o è stata chiusa`
    for (const [, res] of pending) res({ error: { message: closed } })
    pending.clear()
  }
  await send('Runtime.enable')
}

const send = (method, params = {}) =>
  new Promise((res) => {
    if (closed) return res({ error: { message: closed } })
    const id = ++seq
    pending.set(id, res)
    ws.send(JSON.stringify({ id, method, params }))
  })

/** Esegue JS nella pagina e restituisce il valore (aspetta le promesse). */
async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (r.error) throw new Error(r.error.message)
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'evaluate failed')
  return r.result?.result?.value
}

async function waitFor(selector, timeoutMs) {
  const t0 = Date.now()
  let lastLabel = null
  while (Date.now() - t0 < timeoutMs) {
    if (await evaluate(`!!document.querySelector(${JSON.stringify(selector)})`)) return
    // l'app è tornata alla scelta della foto con un errore: inutile aspettare
    const err = await evaluate(`document.querySelector('.pick .error')?.textContent ?? null`)
    if (err) throw new Error(`l'app ha rifiutato la foto: ${err} (errori: ${consoleErrors.join(' | ') || 'nessuno'})`)
    // fase in corso (es. "Cutting out…", "Downloading the cutout model37%"), per capire dove si ferma
    const label = await evaluate(`document.querySelector('.loadbar')?.textContent ?? null`)
    if (label !== lastLabel) console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${label}`)
    lastLabel = label
    await sleep(1000)
  }
  // cosa c'era sullo schermo, per capire dove si è fermato
  console.log('schermo:', await evaluate(`(document.querySelector('.sheet') ?? document.body).innerText.slice(0, 600)`))
  throw new Error(`timeout aspettando ${selector}`)
}

// multi-thread WebAssembly: serve SharedArrayBuffer + memoria condivisa (è quello che usa il ritaglio).
// La WebView di Android può ignorare COOP, quindi crossOriginIsolated da solo non basta come prova.
const THREADS = `(() => { try { return typeof SharedArrayBuffer !== 'undefined' &&
  new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true }).buffer instanceof SharedArrayBuffer } catch { return false } })()`

for (let attempt = 1; ; attempt++) {
  try {
    await connect()
    await waitFor('.tabbar button', 60_000)
    await sleep(3000) // la pagina può ancora essere sostituita subito dopo il primo caricamento
    if (attempt < 3 && !(await evaluate(THREADS))) throw new Error('no wasm threads yet')
    break
  } catch (e) {
    console.log(`avvio, tentativo ${attempt}: ${e.message}`)
    try { ws?.close() } catch { /* già chiusa */ }
    if (attempt >= 5) throw e
    await sleep(3000)
  }
}

const result = { url: target.url }
result.userAgent = await evaluate('navigator.userAgent')
result.crossOriginIsolated = await evaluate('crossOriginIsolated')
result.wasmThreads = await evaluate(THREADS)
result.webviewVersion = result.userAgent.match(/Chrome\/([\d.]+)/)?.[1]
result.cores = await evaluate('navigator.hardwareConcurrency')

await evaluate(`document.querySelector('.tabbar button[aria-label="Wardrobe"]').click()`)
await waitFor('.fab', 10_000)
await evaluate(`document.querySelector('.fab').click()`)
await waitFor('.sheet input[type=file]', 10_000)

// come scegliere una foto dalla galleria (FITOUT_PHOTO=percorso per provarne un'altra, es. una foto vera)
const photo = process.env.FITOUT_PHOTO || 'tests/fixtures/shirt.png'
const mime = /\.jpe?g$/i.test(photo) ? 'image/jpeg' : 'image/png'
const b64 = fs.readFileSync(photo).toString('base64')
const t0 = Date.now()
await evaluate(`(async () => {
  const blob = await (await fetch('data:${mime};base64,${b64}')).blob()
  const dt = new DataTransfer()
  dt.items.add(new File([blob], 'photo', { type: '${mime}' }))
  const input = document.querySelectorAll('.sheet input[type=file]')[1]
  input.files = dt.files
  input.dispatchEvent(new Event('change', { bubbles: true }))
})()`)
await waitFor('.review', 60_000)
result.previewMs = Date.now() - t0
await waitFor('.review.ready', 420_000)
result.reviewMs = Date.now() - t0
result.cutoutOk = await evaluate(`!!document.querySelector('[aria-label="Refine cutout"]')`)
// il tipo arriva dopo la revisione: quanto ci mette, e cosa propone
for (let i = 0; i < 120 && (await evaluate(`!!document.querySelector('.chip.pending')`)); i++) await sleep(500)
result.typeMs = Date.now() - t0
result.typeGuess = await evaluate(`[...document.querySelectorAll('.review .chip')].map((c) => c.textContent).slice(2, 5).join(', ')`)
result.error = await evaluate(`document.querySelector('.review .error')?.textContent ?? null`)
result.stages = await evaluate(`Object.fromEntries(performance.getEntriesByType('measure')
  .filter((m) => m.name.startsWith('fitout:')).map((m) => [m.name.slice(7), Math.round(m.duration)]))`)
result.pageErrors = pageErrors
ws.close()

fs.mkdirSync('test-results', { recursive: true })
fs.writeFileSync('test-results/android.json', JSON.stringify(result, null, 2))
console.log(JSON.stringify(result, null, 2))

if (!result.cutoutOk) throw new Error(`ritaglio fallito nella WebView: ${result.error}`)
if (pageErrors.length) throw new Error(`errori nella pagina: ${pageErrors.join(' | ')}`)

// senza thread il ritaglio funziona lo stesso ma più lento: si segnala, il budget di tempo resta il giudice
if (!result.wasmThreads) console.log('::warning::WebView senza multi-thread WebAssembly: ritaglio a un solo thread')
