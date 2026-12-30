// Dates civiles « AAAA-MM-JJ ». Les calculs se font en UTC pour ignorer les changements d'heure.

const DAY = 86_400_000

export const MIN_DATE = '2026-01-01'
export const MAX_DATE = '2026-12-30'
export const MAX_DAYS = 90

export const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`)

export const addDays = (iso: string, days: number) =>
  new Date(toDate(iso).getTime() + days * DAY).toISOString().slice(0, 10)

/** Nombre de jours entre deux dates, bornes incluses. */
export const daysBetween = (start: string, end: string) =>
  Math.round((toDate(end).getTime() - toDate(start).getTime()) / DAY) + 1
