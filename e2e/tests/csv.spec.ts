import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { audience, choose, open } from './helpers'

const LANGUAGES = [
  {
    lang: 'fr', separator: ';', decimal: ',',
    start: ['Date', 'Visiteurs uniques', 'Pages vues', 'Durée moyenne (s)', 'Taux de rebond (%)'],
  },
  {
    lang: 'en', separator: ',', decimal: '.',
    start: ['Date', 'Unique visitors', 'Page views', 'Average time (s)', 'Bounce rate (%)'],
  },
]

for (const { lang, separator, decimal, start } of LANGUAGES) {
  test(`le CSV ${lang} reste quotidien en mode semaine`, async ({ page, request }) => {
    const { trend } = await audience(request)
    await open(page)
    await choose(page, 'interval', 'Par semaine')
    if (lang === 'en') await page.getByRole('button', { name: 'English' }).click()
    const downloading = page.waitForEvent('download')
    await page.locator('nav button.export').click()
    const file = await downloading
    expect(file.suggestedFilename()).toBe('audience_2026-12-01_2026-12-30.csv')

    const bytes = await readFile(await file.path())
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    const lines = bytes.subarray(3).toString('utf8').replace(/\r\n$/, '').split('\r\n')
    const rows = lines.map((line) => line.slice(1, -1).split(`"${separator}"`))
    expect(rows).toHaveLength(31)
    expect(rows[0]!.slice(0, 5)).toEqual(start)
    expect(rows[0]).toHaveLength(14)

    // Le 24 décembre, comparé au même jour dans la réponse JSON.
    const day = trend[23]!.current
    const row = rows[24]!
    expect(row.slice(0, 3)).toEqual(['2026-12-24', String(day.visitors), String(day.views)])
    for (const [cell, value] of [[row[3], day.avg_session_seconds], [row[4], day.bounce_pct]]) {
      expect(cell).toMatch(new RegExp(`^\\d+\\${decimal}\\d{2}$`))
      expect(Number(String(cell).replace(decimal, '.'))).toBeCloseTo(Number(value), 1)
    }
  })
}
