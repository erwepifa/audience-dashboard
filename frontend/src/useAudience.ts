import { fetchArticle, fetchAudience, type Filters, type Granularity } from './api'
import { useRequest } from './useRequest'

export function useAudience(filters: Filters, granularity: Granularity) {
  return useRequest(JSON.stringify([filters, granularity]), (signal) =>
    fetchAudience(filters, granularity, signal),
  )
}

export function useArticle(id: string, filters: Filters) {
  return useRequest(JSON.stringify([id, filters]), (signal) => fetchArticle(id, filters, signal))
}
