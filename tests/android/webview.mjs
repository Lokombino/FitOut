// Controllo dentro la WebView dell'app Android (via CDP): la pagina deve essere cross-origin isolated
// e il ritaglio deve riuscire. Scrive i tempi in test-results/android.json.
import { chromium } from '@playwright/test'
import fs from 'fs'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await chromium.connectOverCDP('http://localhost:9222', { timeout: 60_000 })
let page
for (let i = 0; i < 30 && !page; i++) {
  page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().startsWith('https://localhost'))
  if (!page) await sleep(2000)
}
if (!page) throw new Error('pagina FitOut non trovata nella WebView')
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.waitForSelector('.tabbar button', { timeout: 60_000 })

const result = { url: page.url(), userAgent: await page.evaluate(() => navigator.userAgent) }
result.crossOriginIsolated = await page.evaluate(() => crossOriginIsolated)
result.cores = await page.evaluate(() => navigator.hardwareConcurrency)

await page.click('.tabbar button[aria-label="Wardrobe"]')
await page.click('.fab')
await page.waitForSelector('.sheet input[type=file]', { state: 'attached' })
const b64 = fs.readFileSync('tests/fixtures/shirt.png').toString('base64')
const t0 = Date.now()
// come scegliere una foto dalla galleria
await page.evaluate(async (b64) => {
  const blob = await (await fetch('data:image/png;base64,' + b64)).blob()
  const dt = new DataTransfer()
  dt.items.add(new File([blob], 'shirt.png', { type: 'image/png' }))
  const input = document.querySelectorAll('.sheet input[type=file]')[1]
  input.files = dt.files
  input.dispatchEvent(new Event('change', { bubbles: true }))
}, b64)
await page.waitForSelector('.review', { timeout: 300_000 })
result.reviewMs = Date.now() - t0
result.cutoutOk = (await page.$('[aria-label="Refine cutout"]')) !== null
result.error = await page.$eval('.review .error', (e) => e.textContent).catch(() => null)
result.stages = await page.evaluate(() =>
  Object.fromEntries(performance.getEntriesByType('measure').filter((m) => m.name.startsWith('fitout:')).map((m) => [m.name.slice(7), Math.round(m.duration)])),
)
result.pageErrors = errors
fs.mkdirSync('test-results', { recursive: true })
fs.writeFileSync('test-results/android.json', JSON.stringify(result, null, 2))
console.log(JSON.stringify(result, null, 2))
await browser.close()

if (!result.crossOriginIsolated) throw new Error('WebView non cross-origin isolated: il ritaglio non usa il multi-thread')
if (!result.cutoutOk) throw new Error(`ritaglio fallito nella WebView: ${result.error}`)
if (errors.length) throw new Error(`errori nella pagina: ${errors.join(' | ')}`)
