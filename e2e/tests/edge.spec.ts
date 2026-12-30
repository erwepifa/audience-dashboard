import { expect, test } from '@playwright/test'
import { audience, choose, open, pickDates, texts } from './helpers'

test('une journée sans trafic affiche des zéros et des tirets', async ({ page, request }) => {
  const filters = { country: 'IT', section: 'sport', device: 'tablet' }
  // Cherche un jour sans session avec ces filtres : le jeu de données est petit.
  let empty: number | undefined
  for (let day = 1; day <= 30 && !empty; day++) {
    const date = `2026-12-${String(day).padStart(2, '0')}`
    const data = await audience(request, { ...filters, start: date, end: date })
    if (data.summary.sessions.current === 0) empty = day
  }
  expect(empty).toBeDefined()
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await open(page)
  await choose(page, 'country', 'Italie')
  await choose(page, 'section', 'Sport')
  await choose(page, 'device', 'Tablette')
  await pickDates(page, `${empty} déc. 2026`, `${empty} déc. 2026`)
  await expect.poll(() => texts(page, '.metric .kNumber')).toEqual(['0', '0', '—', '—'])
  await expect(page.locator('body')).not.toContainText(/NaN|Infinity|undefined|null/)
  await page.locator('.stories tbody .story').first().click()
  await expect(page.locator('dialog .reportHighlights')).toContainText('—')
  await expect(page.locator('dialog')).not.toContainText(/NaN|Infinity|undefined/)
  expect(errors).toEqual([])
})

test('la fiche article affiche une panne et permet de réessayer', async ({ page }) => {
  await open(page)
  await page.route('**/api/articles/**', (route) => route.abort('connectionrefused'))
  await page.locator('.stories tbody .story').first().click()
  const retry = page.locator('dialog').getByRole('button', { name: 'Réessayer' })
  await expect(retry).toBeVisible()
  await page.unroute('**/api/articles/**')
  await retry.click()
  await expect(page.locator('dialog .reportHighlights')).toBeVisible()
})

test("un export en échec est annoncé, puis l'export suivant réussit", async ({ page }) => {
  await open(page)
  await page.route('**/api/audience.csv*', (route) => route.abort('connectionrefused'))
  await page.locator('nav button.export').click()
  await expect(page.locator('#toast')).toBeVisible()
  await expect(page.locator('#toast')).toContainText(/échou|impossible|erreur|pas pu/i)
  await page.unroute('**/api/audience.csv*')
  const downloading = page.waitForEvent('download')
  await page.locator('nav button.export').click()
  await downloading
})

test('passer sous huit jours quitte la vue par semaine', async ({ page }) => {
  await open(page)
  await choose(page, 'interval', 'Par semaine')
  await pickDates(page, '1 déc. 2026', '7 déc. 2026')
  await expect(page.locator('#f-interval')).toBeDisabled()
  await expect(page.locator('#f-interval')).toContainText('Par jour')
  await pickDates(page, '1 déc. 2026', '8 déc. 2026')
  await expect(page.locator('#f-interval')).toBeEnabled()
})
