import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { audience, expectCards, open } from './helpers'

async function violations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  return result.violations.map((rule) => `${rule.id} : ${rule.nodes.map((n) => n.target).join(' ')}`)
}

test('un filtre se choisit entièrement au clavier', async ({ page, request }) => {
  await open(page)
  const filter = page.locator('#f-country')
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab')
    if (await filter.evaluate((element) => element === document.activeElement)) break
  }
  await expect(filter).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown') // France
  await page.keyboard.press('ArrowDown') // Belgique
  await page.keyboard.press('Enter')
  await expect(filter).toContainText('Belgique')
  await expect(filter).toBeFocused()
  await expectCards(page, await audience(request, { country: 'BE' }))
})

test('Échap ferme chaque menu et rend le focus', async ({ page }) => {
  await open(page)
  for (const menu of ['date', 'country', 'section', 'device', 'interval']) {
    const button = page.locator(`#f-${menu}`)
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('#popup')).toBeVisible()
    await expect(button).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Escape')
    await expect(page.locator('#popup')).toBeHidden()
    await expect(button).toBeFocused()
  }
})

test('Échap ferme chaque fenêtre et rend le focus', async ({ page }) => {
  await open(page)
  const openers = [
    page.getByRole('button', { name: 'Guide de lecture' }),
    page.getByRole('button', { name: 'Agrandir le graphique' }),
    page.getByRole('button', { name: 'Détails des appareils' }),
    page.getByRole('button', { name: 'Détail des sources' }),
    page.locator('.stories .textLink'),
    page.locator('.stories tbody .story').first(),
  ]
  for (const opener of openers) {
    await opener.focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('dialog h2')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('dialog')).toBeHidden()
    await expect(opener).toBeFocused()
    await page.waitForTimeout(100) // laisse la fenêtre finir de se fermer avant la suivante
  }
})

test('les graphiques ont un texte de remplacement chiffré', async ({ page }) => {
  await open(page)
  await expect(page.locator('.evolution [role="img"]')).toHaveAttribute('aria-label', /\d/)
  await expect(page.locator('.device strong')).toHaveText([/\d/, /\d/, /\d/])
  await expect(page.locator('.traffic .percents b')).toHaveText([/\d/, /\d/, /\d/, /\d/, /\d/])
})

test('le mouvement réduit coupe les animations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const moving = await page.evaluate(() =>
    [...document.querySelectorAll('*')]
      .filter((element) => {
        const { transitionDuration, animationDuration } = getComputedStyle(element)
        return `${transitionDuration},${animationDuration}`
          .split(',')
          .some((value) => parseFloat(value) > 0.01)
      })
      .map((element) => `${element.tagName}.${element.getAttribute('class') ?? ''}`),
  )
  expect(moving).toEqual([])
  // La courbe est dans son état final dès le premier affichage.
  const chart = page.locator('.evolution [role="img"]')
  const first = await chart.screenshot()
  await page.waitForTimeout(800)
  expect(first.equals(await chart.screenshot())).toBe(true)
})

test('axe-core ne trouve aucune erreur', async ({ page }) => {
  await open(page)
  expect(await violations(page)).toEqual([])
  await page.locator('#f-date').click()
  expect(await violations(page)).toEqual([])
  await page.keyboard.press('Escape')
  await page.locator('.stories .textLink').click()
  expect(await violations(page)).toEqual([])
})

for (const width of [360, 390, 768, 1024, 1440]) {
  test(`aucun défilement horizontal à ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await open(page)
    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(await overflow()).toBeLessThanOrEqual(0)
    for (const canvas of await page.locator('canvas').all()) {
      const box = await canvas.boundingBox()
      if (box) expect(box.x + box.width).toBeLessThanOrEqual(width)
    }
    await page.locator('#f-date').click()
    expect(await overflow()).toBeLessThanOrEqual(0)
    const popup = (await page.locator('#popup').boundingBox())!
    expect(popup.x).toBeGreaterThanOrEqual(0)
    expect(popup.x + popup.width).toBeLessThanOrEqual(width)
  })
}
