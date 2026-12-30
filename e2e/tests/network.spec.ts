import { expect, test } from '@playwright/test'
import { audience, AUDIENCE_API, choose, expectCards, open } from './helpers'

test('une panne affiche une erreur, puis le nouvel essai rend les chiffres', async ({
  page, request,
}) => {
  await open(page)
  await page.route(AUDIENCE_API, (route) => route.abort('connectionrefused'))
  await choose(page, 'country', 'Belgique')
  const retry = page.getByRole('button', { name: 'Réessayer' })
  await expect(retry).toBeVisible()
  // Les chiffres de tous les pays ne doivent pas passer pour ceux de la Belgique.
  await expect(page.locator('.metric .kNumber').filter({ hasText: /\d/, visible: true })).toHaveCount(0)
  await page.unroute(AUDIENCE_API)
  await retry.click()
  await expectCards(page, await audience(request, { country: 'BE' }))
  await expect(retry).toBeHidden()
})

test('une réponse 503 au premier chargement permet de réessayer', async ({ page, request }) => {
  await page.route(AUDIENCE_API, (route) =>
    route.fulfill({
      status: 503,
      json: { error: { code: 'database_unavailable', message: 'Base indisponible.', field: null } },
    }),
  )
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Réessayer' })).toBeVisible()
  await page.unroute(AUDIENCE_API)
  await page.getByRole('button', { name: 'Réessayer' }).click()
  await expectCards(page, await audience(request))
})

test('le dernier choix reste affiché si les réponses arrivent dans le désordre', async ({
  page, request,
}) => {
  await open(page)
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  let late: Promise<void> | undefined
  await page.route(/\/api\/audience\?.*country=BE/, (route) => {
    // La Belgique est retenue. Si la page a annulé sa demande, y répondre peut échouer.
    late = held.then(() => route.continue()).catch(() => {})
  })
  await choose(page, 'country', 'Belgique')
  await expect.poll(() => late !== undefined).toBe(true)
  await choose(page, 'country', 'Suisse')
  const switzerland = await audience(request, { country: 'CH' })
  await expectCards(page, switzerland)
  release()
  await late
  await page.waitForTimeout(500)
  await expectCards(page, switzerland)
  await expect(page.locator('#f-country')).toContainText('Suisse')
})
