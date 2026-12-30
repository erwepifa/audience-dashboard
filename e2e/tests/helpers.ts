import { expect, type APIRequestContext, type Page } from '@playwright/test'

export type Compared = { current: number | null; previous: number | null; change_pct: number | null }
export type Point = {
  start: string
  end: string
  visitors: number
  views: number
  avg_session_seconds: number | null
  bounce_pct: number | null
}
export type Article = {
  id: string
  title: { fr: string; en: string }
  views: Compared
  avg_read_seconds: Compared
}
export type Share = { code: string; sessions: Compared; share_pct: number | null }
export type Audience = {
  period: { start: string; end: string; days: number }
  previous_period: { start: string; end: string; days: number }
  summary: Record<'visitors' | 'sessions' | 'views' | 'avg_session_seconds' | 'bounce_pct', Compared>
  trend: { current: Point; previous: Point }[]
  devices: Share[]
  sources: Share[]
  articles: Article[]
}

export const AUDIENCE_API = /\/api\/audience(\?|$)/

/** Interroge l'API par la même adresse que la page. */
export async function audience(
  request: APIRequestContext,
  filters: Record<string, string> = {},
): Promise<Audience> {
  const response = await request.get('/api/audience', { params: filters })
  expect(response.status()).toBe(200)
  return (await response.json()) as Audience
}

/** Ouvre la page et attend les premiers chiffres. */
export async function open(page: Page): Promise<void> {
  await page.goto(process.env.PAGE_PATH ?? '/')
  await expect(page.locator('.metric')).toHaveCount(4)
  await expect(page.locator('.metric .kNumber').first()).toHaveText(/\d/)
}

/** Remplace les espaces fines et insécables par une espace simple. */
export const plain = (text: string): string => text.replace(/\s+/g, ' ').trim()

const fr = (value: number, digits = 0): string =>
  value.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits })

export const count = (value: number | null): string => (value === null ? '—' : plain(fr(value)))
export const percent = (value: number | null): string =>
  value === null ? '—' : `${plain(fr(value, 1))} %`
export function duration(value: number | null): string {
  if (value === null) return '—'
  const seconds = Math.round(value)
  return `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')} s`
}

export async function texts(page: Page, selector: string): Promise<string[]> {
  return (await page.locator(selector).allTextContents()).map(plain)
}

/** Les quatre cartes affichent exactement les valeurs de l'API. */
export async function expectCards(page: Page, data: Audience): Promise<void> {
  const { visitors, views, avg_session_seconds, bounce_pct } = data.summary
  await expect
    .poll(() => texts(page, '.metric .kNumber'))
    .toEqual([
      count(visitors.current),
      count(views.current),
      duration(avg_session_seconds.current),
      percent(bounce_pct.current),
    ])
}

/** Choisit une option d'un menu de filtre (country, section, device, interval). */
export async function choose(page: Page, menu: string, option: string): Promise<void> {
  await page.locator(`#f-${menu}`).click()
  await page.locator('#popup .option').filter({ hasText: option }).click()
  await expect(page.locator('#popup')).toBeHidden()
}

/** Choisit une plage dans le calendrier, à partir de libellés comme « 1 janv. 2026 ». */
export async function pickDates(page: Page, first: string, last: string): Promise<void> {
  await page.locator('#f-date').click()
  const popup = page.locator('#popup')
  const pick = async (label: string) => {
    const target = popup.getByRole('button', { name: label, exact: true })
    const back = popup.getByRole('button', { name: 'Mois précédent' })
    const next = popup.getByRole('button', { name: 'Mois suivant' })
    while (!(await target.count()) && (await back.isEnabled())) await back.click()
    while (!(await target.count()) && (await next.isEnabled())) await next.click()
    await target.click()
  }
  await pick(first)
  await pick(last)
  await popup.getByRole('button', { name: 'Appliquer' }).click()
}
