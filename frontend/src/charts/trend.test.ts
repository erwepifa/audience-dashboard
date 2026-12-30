import { describe, expect, it } from 'vitest'
import { i18n } from '../i18n'
import { axisBounds, trendLabel, trendOption, visibleTicks, type TrendData } from './trend'

const point = (day: string, value: number | null) => ({ start: day, end: day, value })
const data: TrendData = {
  metric: 'avg_session_seconds',
  granularity: 'day',
  compare: true,
  current: [point('2026-12-01', 70), point('2026-12-02', null), point('2026-12-03', 210)],
  previous: [point('2026-11-28', 40), point('2026-11-29', 80), point('2026-11-30', null)],
}

describe('courbe', () => {
  it('laisse un trou pour une valeur indéfinie', () => {
    const [current] = trendOption(data, i18n.fr, 800).series as { data: unknown[]; connectNulls: boolean }[]
    expect(current?.data).toEqual([70, null, 210])
    expect(current?.connectNulls).toBe(false)
  })

  it('affiche dans l’infobulle les deux vraies dates, et « — » pour null', () => {
    const { formatter } = trendOption(data, i18n.fr, 800).tooltip as {
      formatter: (items: { dataIndex: number }[]) => string
    }
    const html = formatter([{ dataIndex: 1 }])
    expect(html).toContain('2 déc.')
    expect(html).toContain('29 nov.')
    expect(html).toContain('<b>—</b>')
    expect(html).toContain('<b>1 min 20 s</b>')
  })

  it('retire la période précédente quand la comparaison est masquée', () => {
    expect(trendOption({ ...data, compare: false }, i18n.fr, 800).series).toHaveLength(1)
  })

  it('décrit la courbe sans tenir compte des trous', () => {
    expect(trendLabel('Durée moyenne', data, i18n.fr)).toContain('Minimum 1 min 10 s, maximum 3 min 30 s')
    const empty = { ...data, current: [point('2026-12-01', null)] }
    expect(trendLabel('Durée moyenne', empty, i18n.fr)).toContain('Aucune donnée')
  })

  it('garde des axes valides même sans trafic', () => {
    expect(axisBounds('visitors', [0, 0])).toEqual({ min: 0, max: 5, interval: 1 })
    expect(axisBounds('bounce_pct', [null, null])).toEqual({ min: 0, max: 10, interval: 2 })
    expect(axisBounds('bounce_pct', [0, 100])).toEqual({ min: 0, max: 100, interval: 20 })
  })

  it('affiche moins de dates sur un petit écran, toujours avec la première et la dernière', () => {
    expect([...visibleTicks(30, 335, 'day')]).toEqual([0, 15, 29])
    expect(visibleTicks(30, 790, 'day').size).toBe(8)
    expect([...visibleTicks(1, 335, 'day')]).toEqual([0])
  })
})
