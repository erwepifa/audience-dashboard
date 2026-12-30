import { expect, test } from '@playwright/test'

// Chaque refus a un code stable et désigne, si possible, le paramètre en cause.
const REFUSALS: [string, string, number, string][] = [
  ['91 jours', '/api/audience?start=2026-01-01&end=2026-04-01', 422, 'range_too_long'],
  ['bornes inversées', '/api/audience?start=2026-12-10&end=2026-12-01', 422, 'dates_reversed'],
  ['date impossible', '/api/audience?start=2026-02-30&end=2026-03-02', 422, 'invalid_parameter'],
  ['avant 2026', '/api/audience?start=2025-12-31&end=2026-01-02', 422, 'date_out_of_range'],
  ['après le 30 décembre', '/api/audience?end=2026-12-31', 422, 'date_out_of_range'],
  ['pays inconnu', '/api/audience?country=XX', 422, 'invalid_parameter'],
  ['rubrique inconnue', '/api/audience?section=weather', 422, 'invalid_parameter'],
  ['appareil inconnu', '/api/audience?device=watch', 422, 'invalid_parameter'],
  ['granularité inconnue', '/api/audience?granularity=month', 422, 'invalid_parameter'],
  ['paramètre inconnu', '/api/audience?color=red', 422, 'unknown_parameter'],
  ['granularité du CSV', '/api/audience.csv?granularity=week', 422, 'unknown_parameter'],
  ['langue inconnue', '/api/audience.csv?lang=de', 422, 'invalid_parameter'],
  ['article inconnu', '/api/articles/inconnu', 404, 'article_not_found'],
  ['route inconnue', '/api/inconnue', 404, 'not_found'],
]

for (const [label, path, status, code] of REFUSALS) {
  test(`refus : ${label}`, async ({ request }) => {
    const response = await request.get(path)
    const { error } = await response.json()
    expect([response.status(), error.code]).toEqual([status, code])
    expect(Object.keys(error).sort()).toEqual(['code', 'field', 'message'])
    expect(error.message).not.toMatch(/traceback|psycopg|select /i)
  })
}

test("l'API et la base répondent", async ({ request }) => {
  const response = await request.get('/api/health')
  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual({ status: 'ok', database: 'ok' })
})
