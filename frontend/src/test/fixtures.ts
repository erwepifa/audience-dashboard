import type { Article, Audience, Filters } from '../api'
import example from './audience-example.json'

/** Réponse d'exemple du contrat, avec d'autres visiteurs pour reconnaître chaque réponse. */
export function audience(visitors = 3, changes: Partial<Audience> = {}): Audience {
  const base = structuredClone(example) as Audience
  base.summary.visitors.current = visitors
  return { ...base, ...changes }
}

export function article(id: string, views: number, read: number | null, change: number | null): Article {
  return {
    id,
    section: 'culture',
    title: { fr: `Titre ${id}`, en: `Title ${id}` },
    views: { current: views, previous: 0, change_pct: change },
    avg_read_seconds: { current: read, previous: null, change_pct: null },
  }
}

export const filters: Filters = {
  start: '2026-12-01',
  end: '2026-12-02',
  country: null,
  section: null,
  device: null,
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
