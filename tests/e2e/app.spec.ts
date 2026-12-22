import { devices, expect, test, type Page } from '@playwright/test'
import { addItem, openApp, record, tab, watchErrors } from './helpers'

// budget (ms): il primo ritaglio scarica i modelli; gli altri devono essere veloci
const B = {
  firstReview: Number(process.env.BUDGET_FIRST ?? 150_000),
  review: Number(process.env.BUDGET_REVIEW ?? 20_000),
  typed: Number(process.env.BUDGET_TYPED ?? 25_000),
  startup: Number(process.env.BUDGET_STARTUP ?? 3_000),
  // la foto deve comparire nella revisione quasi subito, anche mentre il ritaglio lavora
  preview: Number(process.env.BUDGET_PREVIEW ?? 2_000),
}

test.describe.configure({ mode: 'serial' })

// una sola sessione per tutti i test, come lei che usa l'app di fila (dati e modelli restano)
let page: Page
let errors: string[]
test.beforeAll(async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], baseURL: 'http://localhost:4173' })
  page = await ctx.newPage()
  errors = watchErrors(page)
})
test.afterEach(() => {
  expect(errors, 'errori in console o eccezioni').toEqual([])
})

test('si apre veloce, in inglese, senza errori, isolata per il multi-thread', async ({}, info) => {
  const t0 = Date.now()
  await openApp(page)
  record(info, 'startup', Date.now() - t0, B.startup)
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true)
  await expect(page.locator('.cover .ed-word')).toBeVisible()
  await tab(page, 'Outfit')
  await expect(page.getByRole('button', { name: 'Everyday' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sport' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('aggiungere capi: ritaglio, tipo riconosciuto, card nell\'armadio', async ({}, info) => {

  const first = await addItem(page, 'shirt.png')
  record(info, 'cutout first (downloads models)', first.review, B.firstReview)
  await expect(page.locator('[aria-label="Refine cutout"]')).toBeVisible()
  await page.locator('.sheet .btn.primary', { hasText: /^Save$/ }).click()
  await expect(page.locator('.sheet')).toHaveCount(0)
  await expect(page.locator('.card .card-dot').first()).toBeVisible()

  const second = await addItem(page, 'jeans.png')
  record(info, 'preview (photo on screen)', second.preview, B.preview)
  record(info, 'cutout (models cached)', second.review, B.review)
  record(info, 'cutout + type (models cached)', second.typed, B.typed)
  await expect(page.locator('.review .chip.active').first()).toBeVisible()
  await page.locator('.sheet .btn.primary', { hasText: /^Save$/ }).click()
  await expect(page.locator('.card:not(.add)')).toHaveCount(2)
})

test('Refine: gomma, annulla, fatto', async () => {
  await addItem(page, 'person.png')
  await page.locator('[aria-label="Refine cutout"]').click()
  const canvas = page.locator('.refine-canvas')
  await expect(canvas).toBeVisible()
  const box = (await canvas.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5, { steps: 12 })
  await page.mouse.up()
  await expect(page.locator('[aria-label="Undo"]')).toBeEnabled()
  await page.locator('[aria-label="Magic wand"]').click()
  await page.mouse.click(box.x + 4, box.y + 4)
  await page.locator('[aria-label="Undo"]').click()
  await page.locator('.sheet .btn.primary', { hasText: 'Done' }).click()
  await expect(page.locator('.refine-canvas')).toHaveCount(0)
  await expect(page.locator('.review')).toBeVisible()
  await page.locator('.sheet-head button').click()
  await expect(page.locator('.sheet')).toHaveCount(0)
})

test('armadio: Everyday / Sport / Jewelry', async () => {
  await tab(page, 'Wardrobe')
  for (const [seg, cat] of [['Sport', 'Tops'], ['Jewelry', 'Necklaces'], ['Everyday', 'Tops']]) {
    await page.locator('.page-head .segment button', { hasText: seg }).click()
    await expect(page.locator('.cat-head h3', { hasText: cat })).toBeVisible()
  }
})

test('outfit: salva, cataloga lo stile, ritrova con i filtri', async () => {
  await tab(page, 'Outfit')
  await page.locator('[aria-label="Save outfit"]').click()
  await tab(page, 'Favorites')
  await page.locator('.fav-grid .fav').first().click()
  await page.locator('.sheet .chip', { hasText: 'Elegant' }).click()
  await page.locator('.sheet-head button').click()
  await expect(page.locator('.fav-tags', { hasText: 'Elegant' })).toBeVisible()
  await page.locator('.filters .chip', { hasText: 'Elegant' }).click()
  await expect(page.locator('.fav-grid .fav')).toHaveCount(1)
  await page.locator('.filters input').fill('nothing-matches-this')
  await expect(page.locator('.fav-grid .fav')).toHaveCount(0)
})

test('calendario e preferiti si aprono', async () => {
  await tab(page, 'Calendar')
  await expect(page.locator('.day-title')).toHaveText('Today')
  await tab(page, 'Favorites')
  for (const s of ['Runway', 'Wishlist', 'Favorites']) await page.locator('.page-head .segment button', { hasText: s }).click()
})
