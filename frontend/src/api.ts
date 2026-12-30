// Types du contrat JSON et appels HTTP. Aucun calcul statistique ici : tout vient de l'API.

export const COUNTRIES = ['FR', 'BE', 'CH', 'DE', 'ES', 'IT'] as const
export const SECTIONS = ['society', 'environment', 'culture', 'business', 'sport'] as const
export const DEVICES = ['mobile', 'desktop', 'tablet'] as const
export const SOURCES = ['organic', 'direct', 'social', 'referral', 'newsletter'] as const

export type Country = (typeof COUNTRIES)[number]
export type Section = (typeof SECTIONS)[number]
export type Device = (typeof DEVICES)[number]
export type Source = (typeof SOURCES)[number]
export type Granularity = 'day' | 'week'
export type Lang = 'fr' | 'en'

export interface Filters {
  start: string
  end: string
  country: Country | null
  section: Section | null
  device: Device | null
}

export interface Period {
  start: string
  end: string
  days: number
}

/** `null` = valeur indéfinie (division par zéro), à afficher « — ». */
export interface Comparison {
  current: number | null
  previous: number | null
  change_pct: number | null
}

export interface CountComparison extends Comparison {
  current: number
  previous: number
}

export interface Point {
  start: string
  end: string
  visitors: number
  sessions: number
  views: number
  avg_session_seconds: number | null
  bounce_pct: number | null
}

export interface Share<Code extends string> {
  code: Code
  sessions: CountComparison
  share_pct: number | null
}

export interface Article {
  id: string
  section: Section
  title: Record<Lang, string>
  views: CountComparison
  avg_read_seconds: Comparison
}

export interface Audience {
  filters: Filters & { granularity: Granularity }
  period: Period
  previous_period: Period
  summary: {
    visitors: CountComparison
    sessions: CountComparison
    views: CountComparison
    avg_session_seconds: Comparison
    bounce_pct: Comparison
  }
  daily: Point[]
  trend: { current: Point; previous: Point }[]
  devices: Share<Device>[]
  sources: Share<Source>[]
  articles: Article[]
}

export interface ArticleDetail {
  period: Period
  previous_period: Period
  article: Pick<Article, 'id' | 'section' | 'title'>
  views: CountComparison
  avg_read_seconds: Comparison
  daily: { current: { date: string; views: number }; previous: { date: string; views: number } }[]
}

/** Erreur prête à traduire : `code` vient de l'API, ou vaut `network` si elle est injoignable. */
export class ApiError extends Error {
  readonly code: string
  readonly status: number

  constructor(code: string, status = 0) {
    super(code)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

function toQuery(filters: Filters, extra: Record<string, string> = {}): string {
  const query = new URLSearchParams({ start: filters.start, end: filters.end })
  for (const key of ['country', 'section', 'device'] as const) {
    const value = filters[key]
    if (value) query.set(key, value)
  }
  for (const [key, value] of Object.entries(extra)) query.set(key, value)
  return query.toString()
}

async function request(url: string, signal?: AbortSignal): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url, { signal })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError('network')
  }
  if (response.ok) return response
  const body = (await response.json().catch(() => null)) as { error?: { code?: string } } | null
  throw new ApiError(body?.error?.code ?? 'network', response.status)
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await request(url, signal)
  try {
    return (await response.json()) as T
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError('invalid_response', response.status)
  }
}

export function fetchAudience(filters: Filters, granularity: Granularity, signal?: AbortSignal) {
  return getJson<Audience>(`/api/audience?${toQuery(filters, { granularity })}`, signal)
}

export function fetchArticle(id: string, filters: Filters, signal?: AbortSignal) {
  return getJson<ArticleDetail>(`/api/articles/${encodeURIComponent(id)}?${toQuery(filters)}`, signal)
}

export async function fetchCsv(filters: Filters, lang: Lang): Promise<Blob> {
  // `blob()` garde les octets tels quels, donc aussi le BOM attendu par les tableurs.
  return (await request(`/api/audience.csv?${toQuery(filters, { lang })}`)).blob()
}
