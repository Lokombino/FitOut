import { expect, type Page, type TestInfo } from '@playwright/test'
import fs from 'fs'
import path from 'path'

export const fixture = (name: string) => path.join(import.meta.dirname, '..', 'fixtures', name)

/** Tempi misurati: finiscono nel report e in test-results/timings.json, leggibili anche da un agente. */
const timings: Record<string, number> = {}
export function record(info: TestInfo, key: string, ms: number, budget: number) {
  timings[key] = ms
  info.annotations.push({ type: 'timing', description: `${key}: ${ms} ms (budget ${budget} ms)` })
  fs.mkdirSync('test-results', { recursive: true })
  fs.writeFileSync('test-results/timings.json', JSON.stringify(timings, null, 2))
  expect(ms, `${key} è troppo lento: ${ms} ms, budget ${budget} ms`).toBeLessThanOrEqual(budget)
}

/** Errori in console o eccezioni: un'app "pulita" non ne ha. */
export function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    const t = m.text()
    // rete esterna (meteo, CDN) instabile in CI: non è un bug dell'app
    if (/Failed to load resource|net::ERR_/.test(t)) return
    errors.push(`console: ${t}`)
  })
  return errors
}

export async function openApp(page: Page) {
  // presentazione e apertura si vedono al primo avvio: nei test si salta
  await page.addInitScript(() => {
    localStorage.setItem('fitout.onboarded', '1')
    sessionStorage.setItem('fitout.opened', '1')
  })
  await page.goto('/')
  await expect(page.locator('.tabbar button')).toHaveCount(5)
}

export const tab = (page: Page, label: 'Home' | 'Outfit' | 'Wardrobe' | 'Calendar' | 'Favorites') =>
  page.locator(`.tabbar button[aria-label="${label}"]`).click()

/** Aggiunge un capo dalla galleria e restituisce i tempi (revisione pronta, tipo riconosciuto). */
export async function addItem(page: Page, file: string) {
  await tab(page, 'Wardrobe')
  await page.locator('.fab').click()
  const t0 = Date.now()
  await page.locator('.sheet input[type=file]').nth(1).setInputFiles(fixture(file))
  await expect(page.locator('.review')).toBeVisible({ timeout: 30_000 })
  const preview = Date.now() - t0
  await expect(page.locator('.review.ready')).toBeVisible({ timeout: 200_000 })
  const review = Date.now() - t0
  await expect(page.locator('.chip.pending')).toHaveCount(0, { timeout: 120_000 })
  const typed = Date.now() - t0
  // fasi misurate dall'app (fitout:*): dicono quale passaggio è lento
  const stages = await page.evaluate(() => {
    const out: Record<string, number> = {}
    for (const m of performance.getEntriesByType('measure')) if (m.name.startsWith('fitout:')) out[m.name.slice(7)] = Math.round(m.duration)
    performance.clearMeasures()
    return out
  })
  fs.mkdirSync('test-results', { recursive: true })
  const f = 'test-results/stages.json'
  const all = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}
  all[file + (all[file] ? ' #2' : '')] = stages
  fs.writeFileSync(f, JSON.stringify(all, null, 2))
  return { preview, review, typed, stages }
}
