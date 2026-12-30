import type { Article, Filters, Granularity, Lang } from './api'
import { daysBetween } from './dates'

export const METRICS = ['visitors', 'views', 'avg_session_seconds', 'bounce_pct'] as const
export type Metric = (typeof METRICS)[number]
export type SortKey = 'views' | 'read' | 'change'
export type Dimension = 'country' | 'section' | 'device'

export const PAGE_SIZE = 5
export const DEFAULT_FILTERS: Filters = {
  start: '2026-12-01',
  end: '2026-12-30',
  country: null,
  section: null,
  device: null,
}

export interface State {
  filters: Filters
  granularity: Granularity
  metric: Metric
  compare: boolean
  lang: Lang
  sort: SortKey
  ascending: boolean
  page: number
}

export const initialState: State = {
  filters: DEFAULT_FILTERS,
  granularity: 'day',
  metric: 'visitors',
  compare: true,
  lang: 'fr',
  sort: 'views',
  ascending: false,
  page: 0,
}

export type Action =
  | { type: 'dates'; start: string; end: string }
  | { type: 'filter'; filters: Partial<Pick<Filters, Dimension>> }
  | { type: 'granularity'; granularity: Granularity }
  | { type: 'metric'; metric: Metric }
  | { type: 'toggleCompare' }
  | { type: 'lang'; lang: Lang }
  | { type: 'sort'; sort: SortKey }
  | { type: 'page'; page: number }
  | { type: 'reset' }

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'dates': {
      const { start, end } = action
      // La vue par semaine n'a de sens qu'au-delà de sept jours.
      const granularity = daysBetween(start, end) <= 7 ? 'day' : state.granularity
      return { ...state, filters: { ...state.filters, start, end }, granularity, page: 0 }
    }
    case 'filter':
      return { ...state, filters: { ...state.filters, ...action.filters }, page: 0 }
    case 'granularity':
      return { ...state, granularity: action.granularity }
    case 'metric':
      return { ...state, metric: action.metric }
    case 'toggleCompare':
      return { ...state, compare: !state.compare }
    case 'lang':
      return { ...state, lang: action.lang }
    case 'sort':
      return {
        ...state,
        sort: action.sort,
        ascending: state.sort === action.sort ? !state.ascending : false,
        page: 0,
      }
    case 'page':
      return { ...state, page: action.page }
    case 'reset':
      return { ...initialState, lang: state.lang }
  }
}

export function isFiltered({ start, end, country, section, device }: Filters): boolean {
  const changedDates = start !== DEFAULT_FILTERS.start || end !== DEFAULT_FILTERS.end
  return changedDates || country !== null || section !== null || device !== null
}

const sortValue: Record<SortKey, (article: Article) => number | null> = {
  views: (article) => article.views.current,
  read: (article) => article.avg_read_seconds.current,
  change: (article) => article.views.change_pct,
}

/** Trie sans modifier la liste reçue. Les valeurs indéfinies restent à la fin dans les deux sens. */
export function sortArticles(articles: Article[], sort: SortKey, ascending: boolean): Article[] {
  const value = sortValue[sort]
  return articles.toSorted((a, b) => {
    const x = value(a)
    const y = value(b)
    if (x === null || y === null) return Number(x === null) - Number(y === null)
    return ascending ? x - y : y - x
  })
}
