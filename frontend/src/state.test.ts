import { describe, expect, it } from 'vitest'
import { DEFAULT_FILTERS, initialState, isFiltered, reducer, sortArticles } from './state'
import { article } from './test/fixtures'

const ids = (list: { id: string }[]) => list.map(({ id }) => id).join('')

describe('tri des articles', () => {
  const articles = [article('a', 5, 60, null), article('b', 9, null, -10), article('c', 7, 80, 25)]

  it('trie dans les deux sens sans modifier la liste reçue', () => {
    expect(ids(sortArticles(articles, 'views', false))).toBe('bca')
    expect(ids(sortArticles(articles, 'views', true))).toBe('acb')
    expect(ids(articles)).toBe('abc')
  })

  it('garde les valeurs indéfinies à la fin dans les deux sens', () => {
    expect(ids(sortArticles(articles, 'change', false))).toBe('cba')
    expect(ids(sortArticles(articles, 'change', true))).toBe('bca')
    expect(ids(sortArticles(articles, 'read', false))).toBe('cab')
    expect(ids(sortArticles(articles, 'read', true))).toBe('acb')
  })
})

describe('réducteur', () => {
  it('conserve toute la sélection au changement de langue', () => {
    const before = reducer(initialState, { type: 'filter', filters: { country: 'BE' } })
    expect(reducer(before, { type: 'lang', lang: 'en' })).toEqual({ ...before, lang: 'en' })
  })

  it('revient à la vue par jour quand la période ne dépasse pas sept jours', () => {
    const weekly = reducer(initialState, { type: 'granularity', granularity: 'week' })
    const dates = (start: string) => reducer(weekly, { type: 'dates', start, end: '2026-12-30' })
    expect(dates('2026-12-24').granularity).toBe('day')
    expect(dates('2026-12-23').granularity).toBe('week')
  })

  it('réinitialise tout sauf la langue', () => {
    let state = reducer(initialState, { type: 'lang', lang: 'en' })
    state = reducer(state, { type: 'filter', filters: { device: 'mobile' } })
    expect(isFiltered(state.filters)).toBe(true)
    state = reducer(state, { type: 'reset' })
    expect(state).toEqual({ ...initialState, lang: 'en' })
    expect(isFiltered(DEFAULT_FILTERS)).toBe(false)
  })

  it('inverse le sens quand on reclique sur la même colonne et revient à la première page', () => {
    const paged = reducer(initialState, { type: 'page', page: 2 })
    const once = reducer(paged, { type: 'sort', sort: 'read' })
    expect(once).toMatchObject({ sort: 'read', ascending: false, page: 0 })
    expect(reducer(once, { type: 'sort', sort: 'read' }).ascending).toBe(true)
  })
})
