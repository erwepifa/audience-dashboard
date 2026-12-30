import type { Lang } from './api'
import { toDate } from './dates'
import type { Metric } from './state'

export const UNDEFINED_VALUE = '—'

/** Fonctions d'affichage d'une langue. Seul endroit où les nombres de l'API sont arrondis. */
export function createFormat(lang: Lang) {
  const locale = lang === 'fr' ? 'fr-FR' : 'en-GB'

  const number = (value: number, digits = 0) =>
    value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })

  const percent = (value: number | null) =>
    value === null ? UNDEFINED_VALUE : `${number(value, 1)}${lang === 'fr' ? '\u202f' : ''}%`

  const duration = (seconds: number | null) => {
    if (seconds === null) return UNDEFINED_VALUE
    const total = Math.round(seconds)
    return `${Math.floor(total / 60)} min ${String(total % 60).padStart(2, '0')} s`
  }

  /** Grand nombre abrégé : 1,99 M ou 97,09 k. */
  const short = (value: number) => {
    if (value >= 1e6) return `${number(value / 1e6, 2)} M`
    return value >= 1000 ? `${number(value / 1000, 2)} k` : number(value)
  }

  const metric = (value: number | null, name: Metric) => {
    if (value === null) return UNDEFINED_VALUE
    if (name === 'avg_session_seconds') return duration(value)
    return name === 'bounce_pct' ? percent(value) : number(value)
  }

  const axis = (value: number, name: Metric) => {
    if (name === 'avg_session_seconds') {
      const total = Math.round(value)
      return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
    }
    if (name === 'bounce_pct') return `${number(value, Number.isInteger(value) ? 0 : 1)}%`
    if (value >= 1e6) return `${number(value / 1e6, value % 1e6 ? 1 : 0)} M`
    if (value >= 1000) return `${number(value / 1000, value % 1000 ? 1 : 0)} k`
    return number(value, Number.isInteger(value) ? 0 : 1)
  }

  const dateWith = (iso: string, options: Intl.DateTimeFormatOptions) =>
    toDate(iso).toLocaleDateString(locale, { timeZone: 'UTC', ...options })

  const date = (iso: string, year = false) =>
    dateWith(iso, { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) })

  const month = (iso: string) => dateWith(iso, { month: 'long', year: 'numeric' })

  /** « 1 – 30 déc. 2026 » : le mois et l'année communs ne sont écrits qu'une fois. */
  const range = (start: string, end: string, year = true) => {
    if (start === end) return date(start, year)
    const sameMonth = start.slice(0, 7) === end.slice(0, 7)
    const sameYear = start.slice(0, 4) === end.slice(0, 4)
    const first = sameMonth ? String(toDate(start).getUTCDate()) : date(start, !sameYear)
    return `${first} – ${date(end, year)}`
  }

  return { number, percent, duration, short, metric, axis, date, month, range }
}

export type Format = ReturnType<typeof createFormat>
