// Captures de la page aux tailles de référence : node capture.mjs [dossier] [adresse]
// SCALE=2 double leur netteté, comme pour celles du README.
import { mkdir } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const folder = process.argv[2] ?? '../artifacts'
const url = process.argv[3] ?? process.env.BASE_URL ?? 'http://127.0.0.1:5183'

await mkdir(folder, { recursive: true })
const deviceScaleFactor = Number(process.env.SCALE ?? 1)
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'chrome' })

async function shot(name, width, height, prepare, fullPage = true) {
  const page = await browser.newPage({
    viewport: { width, height }, deviceScaleFactor, locale: 'fr-FR', timezoneId: 'Europe/Paris',
  })
  await page.goto(url)
  await page.locator('.metric .kNumber').first().waitFor()
  await prepare?.(page)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1000) // fin des animations
  await page.screenshot({ path: `${folder}/${name}.png`, fullPage })
  await page.close()
}

const choose = async (page, menu, option) => {
  await page.locator(`#f-${menu}`).click()
  await page.locator('#popup .option').filter({ hasText: option }).click()
}

await shot('ordinateur', 1440, 1209)
await shot('survol', 1440, 1209, async (page) => {
  await page.waitForTimeout(1000)
  await page.mouse.move(640, 550)
  await page.mouse.move(651, 550, { steps: 3 })
})
await shot('filtres', 1400, 1084, async (page) => {
  await page.locator('#f-date').click()
  await page.locator('#popup .presets button').last().click()
  await page.locator('#popup .calActions button').last().click()
  await choose(page, 'country', 'Belgique')
  await choose(page, 'section', 'Environnement')
  await choose(page, 'device', 'Mobile')
  await page.locator('.metric').nth(2).click()
  await page.locator('.evolution .legend button').click()
  await choose(page, 'interval', 'Par semaine')
  await page.mouse.move(5, 5)
})
await shot('mobile', 390, 844)
await shot('article', 360, 738, async (page) => {
  await choose(page, 'device', 'Ordinateur')
  await page.waitForLoadState('networkidle')
  await page.locator('.stories tbody .story').first().click()
}, false)
for (const width of [360, 768, 1024]) await shot(`largeur-${width}`, width, 900)
await shot('calendrier', 390, 844, (page) => page.locator('#f-date').click(), false)

await browser.close()
