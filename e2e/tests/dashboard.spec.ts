import { expect, test } from '@playwright/test'
import {
  audience, choose, count, duration, expectCards, open, percent, pickDates, plain, texts,
} from './helpers'

const DECEMBER = { start: '2026-12-01', end: '2026-12-30' }
// Chaque part porte aussi le nom de sa source, pour les lecteurs d'écran.
const SOURCES = [
  'Recherche organique', 'Accès direct', 'Réseaux sociaux', 'Sites référents', 'Newsletter',
]
const chart = '.evolution [role="img"]'

test('la vue par défaut compare décembre à novembre', async ({ page, request }) => {
  const data = await audience(request)
  expect(data.period).toEqual({ ...DECEMBER, days: 30 })
  expect(data.previous_period).toEqual({ start: '2026-11-01', end: '2026-11-30', days: 30 })
  await open(page)
  await expect(page.locator('#f-date')).toContainText('1 – 30 déc. 2026')
  await expectCards(page, data)
})

test('chaque indicateur change la courbe, son unité et son infobulle', async ({ page, request }) => {
  const day = (await audience(request)).trend[14]!
  await open(page)
  const cases = [
    ['Visiteurs uniques', count],
    ['Pages vues', count],
    ['Durée moyenne', duration],
    ['Taux de rebond', percent],
  ] as const
  const fields = ['visitors', 'views', 'avg_session_seconds', 'bounce_pct'] as const
  for (const [index, [name, format]] of cases.entries()) {
    const card = page.locator('.metric').nth(index)
    await card.click()
    await expect(card).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator(chart)).toHaveAttribute('aria-label', new RegExp(`^${name}`))
    // Position du 15 décembre : quinzième des trente points, entre les marges du graphique.
    const box = (await page.locator(chart).boundingBox())!
    await page.mouse.move(box.x + 10, box.y + 100)
    await page.mouse.move(box.x + 53 + ((box.width - 83) * 14) / 29, box.y + 100, { steps: 4 })
    const rows = page.locator(`${chart} .tiprow`)
    await expect(rows).toHaveCount(2)
    const [now, before] = (await rows.allTextContents()).map(plain)
    const values = [day.current, day.previous].map((point) => format(point[fields[index]!]))
    expect(now).toBe(`15 déc.${values[0]}`)
    expect(before).toBe(`15 nov.${values[1]}`)
  }
})

test('la légende masque puis réaffiche la période précédente', async ({ page }) => {
  await open(page)
  const legend = page.locator('.evolution .legend button')
  await expect(legend).toHaveAttribute('aria-pressed', 'true')
  await legend.click()
  await expect(legend).toHaveAttribute('aria-pressed', 'false')
  await legend.click()
  await expect(legend).toHaveAttribute('aria-pressed', 'true')
})

test('le calendrier accepte les raccourcis, une plage libre et un seul jour', async ({
  page, request,
}) => {
  await open(page)
  for (const [days, start] of [['7', '2026-12-24'], ['14', '2026-12-17'], ['90', '2026-10-02']]) {
    await page.locator('#f-date').click()
    await page.locator('#popup').getByRole('button', { name: `${days} jours`, exact: true }).click()
    await page.locator('#popup').getByRole('button', { name: 'Appliquer' }).click()
    await expectCards(page, await audience(request, { start: start!, end: '2026-12-30' }))
  }
  await pickDates(page, '1 janv. 2026', '31 mars 2026')
  await expectCards(page, await audience(request, { start: '2026-01-01', end: '2026-03-31' }))
  await pickDates(page, '29 mars 2026', '29 mars 2026')
  await expectCards(page, await audience(request, { start: '2026-03-29', end: '2026-03-29' }))
  await expect(page.locator('#f-interval')).toBeDisabled()
})

test('annuler le calendrier garde les dates', async ({ page }) => {
  await open(page)
  const before = await page.locator('#f-date').textContent()
  await page.locator('#f-date').click()
  await page.locator('#popup').getByRole('button', { name: '7 jours', exact: true }).click()
  await page.locator('#popup').getByRole('button', { name: 'Annuler' }).click()
  await expect(page.locator('#popup')).toBeHidden()
  await expect(page.locator('#f-date')).toHaveText(before!)
})

test('la semaine regroupe 30 jours en cinq blocs, dont un de deux jours', async ({
  page, request,
}) => {
  const data = await audience(request, { ...DECEMBER, granularity: 'week' })
  expect(data.trend.map(({ current }) => [current.start, current.end])).toEqual([
    ['2026-12-01', '2026-12-07'],
    ['2026-12-08', '2026-12-14'],
    ['2026-12-15', '2026-12-21'],
    ['2026-12-22', '2026-12-28'],
    ['2026-12-29', '2026-12-30'],
  ])
  await open(page)
  const weekly = page.waitForResponse((response) => response.url().includes('granularity=week'))
  await choose(page, 'interval', 'Par semaine')
  await weekly
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  const box = (await page.locator(chart).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + 100)
  await page.mouse.move(box.x + box.width - 60, box.y + 100, { steps: 4 })
  const rows = page.locator(`${chart} .tiprow`)
  await expect(rows.first()).toContainText('29 – 30 déc.')
  await expect(rows.last()).toContainText('29 – 30 nov.')
})

test('Belgique, Environnement et Mobile filtrent toute la page', async ({ page, request }) => {
  const filters = { country: 'BE', section: 'environment', device: 'mobile' }
  const data = await audience(request, filters)
  await open(page)
  await choose(page, 'country', 'Belgique')
  await choose(page, 'section', 'Environnement')
  await choose(page, 'device', 'Mobile')
  await expectCards(page, data)
  await expect.poll(() => texts(page, '.device strong')).toEqual(
    data.devices.map((line) => percent(line.share_pct)),
  )
  expect(await texts(page, '.traffic .percents b')).toEqual(
    data.sources.map((line, index) => `${SOURCES[index]} : ${percent(line.share_pct)}`),
  )
  expect(await texts(page, '.stories tbody .headline')).toEqual(
    data.articles.slice(0, 5).map((article) => plain(article.title.fr)),
  )
  expect(await texts(page, '.stories tbody .views')).toEqual(
    data.articles.slice(0, 5).map((article) => count(article.views.current)),
  )

  const first = data.articles[0]!
  const asked = page.waitForRequest((sent) => sent.url().includes(`/api/articles/${first.id}`))
  await page.locator('.stories tbody .story').first().click()
  const sent = new URL((await asked).url()).searchParams
  for (const [name, value] of Object.entries(filters)) expect(sent.get(name)).toBe(value)
  await expect(page.locator('dialog .reportHighlights')).toContainText(
    duration(first.avg_read_seconds.current),
  )
})

test("l'anneau filtre par appareil, puis la réinitialisation rend la vue de départ", async ({
  page, request,
}) => {
  await open(page)
  await expect(page.locator('.undo')).toHaveCount(0)
  // Bord droit de l'anneau : la part du mobile, première dans le sens horaire.
  const ring = (await page.locator('#ring').boundingBox())!
  await page.waitForTimeout(700) // fin de l'animation d'arrivée
  const radius = (Math.min(ring.width, ring.height) / 2) * 0.8
  await page.mouse.click(ring.x + ring.width / 2 + radius, ring.y + ring.height / 2)
  await expect(page.locator('#f-device')).toContainText('Mobile')
  await expectCards(page, await audience(request, { device: 'mobile' }))

  await page.locator('.device').nth(1).click()
  await expectCards(page, await audience(request, { device: 'desktop' }))
  await page.locator('.undo').click()
  await expect(page.locator('#f-device')).toContainText('Tous les appareils')
  await expectCards(page, await audience(request))
})

test('les articles se trient, se paginent et gardent leur contexte', async ({ page, request }) => {
  const { articles } = await audience(request)
  await open(page)
  const headlines = () => texts(page, '.stories tbody .headline')
  const titles = articles.map((article) => plain(article.title.fr))
  expect(await headlines()).toEqual(titles.slice(0, 5))
  await expect(page.locator('.pager')).toContainText('1–5 sur 15')

  await page.getByRole('button', { name: 'Page suivante' }).click()
  await expect.poll(headlines).toEqual(titles.slice(5, 10))
  await page.locator('.stories tbody .story').first().click()
  await expect(page.locator('dialog h2')).toHaveText(articles[5]!.title.fr)
  await page.locator('dialog').getByRole('button', { name: 'Fermer' }).click()
  await expect(page.locator('dialog')).toBeHidden()
  await expect.poll(headlines).toEqual(titles.slice(5, 10))

  for (const [column, key] of [['read', 'avg_read_seconds'], ['views', 'views']] as const) {
    const values = articles.map((article) => article[key].current!).sort((a, b) => b - a)
    const format = key === 'views' ? count : duration
    const cells = () => texts(page, `.stories tbody .${column}`)
    await page.locator(`.stories th.${column} button`).click()
    await expect(page.locator(`.stories th.${column}`)).toHaveAttribute('aria-sort', 'descending')
    await expect.poll(cells).toEqual(values.slice(0, 5).map(format))
    await page.locator(`.stories th.${column} button`).click()
    await expect(page.locator(`.stories th.${column}`)).toHaveAttribute('aria-sort', 'ascending')
    await expect.poll(cells).toEqual(values.toReversed().slice(0, 5).map(format))
  }

  await page.locator('.stories .textLink').click()
  await expect(page.locator('dialog .longlist button')).toHaveCount(15)
  await page.locator('dialog .longlist button').nth(2).click()
  await expect(page.locator('dialog .reportHighlights')).toBeVisible()
})

test('la langue change sans perdre la sélection', async ({ page }) => {
  await open(page)
  await choose(page, 'country', 'Belgique')
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.locator('h1')).toHaveText('Overview')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('#f-country')).toContainText('Belgium')
})
