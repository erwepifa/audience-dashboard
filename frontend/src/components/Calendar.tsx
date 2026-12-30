import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { addDays, daysBetween, MAX_DATE, MAX_DAYS, toDate } from '../dates'
import { useI18n } from '../i18n'
import { Icon, IconButton } from './Icon'

const PRESETS = [7, 14, 30, 90]

const monthStart = (month: number) => `2026-${String(month + 1).padStart(2, '0')}-01`

interface CalendarProps {
  start: string
  end: string
  onApply: (start: string, end: string) => void
  onCancel: () => void
}

/** Le choix reste un brouillon jusqu'à « Appliquer ». Un premier clic fixe un bout, le second l'autre. */
export function Calendar({ start, end, onApply, onCancel }: CalendarProps) {
  const { t, f } = useI18n()
  const [draft, setDraft] = useState<{ start: string; end: string | null }>({ start, end })
  const [month, setMonth] = useState(() => toDate(end).getUTCMonth())

  const first = monthStart(month)
  const length = new Date(Date.UTC(2026, month + 1, 0)).getUTCDate()
  const days = Array.from({ length }, (_, i) => addDays(first, i))
  const blanks = (toDate(first).getUTCDay() + 6) % 7
  const count = draft.end === null ? 0 : daysBetween(draft.start, draft.end)

  const pick = (day: string) => {
    if (draft.end !== null) setDraft({ start: day, end: null })
    else if (day < draft.start) setDraft({ start: day, end: draft.start })
    else setDraft({ start: draft.start, end: day })
  }

  const isDisabled = (day: string) => {
    if (day > MAX_DATE) return true
    if (draft.end !== null) return false
    const [from, to] = day < draft.start ? [day, draft.start] : [draft.start, day]
    return daysBetween(from, to) > MAX_DAYS
  }

  const dayClass = (day: string) => {
    if (day === draft.start || day === draft.end) return 'edge'
    return draft.end !== null && day > draft.start && day < draft.end ? 'between' : ''
  }

  return (
    <>
      <div className="presets">
        {PRESETS.map((n) => (
          <button
            key={n}
            type="button"
            className={count === n && draft.end === MAX_DATE ? 'on' : ''}
            aria-pressed={count === n && draft.end === MAX_DATE}
            onClick={() => {
              setDraft({ start: addDays(MAX_DATE, 1 - n), end: MAX_DATE })
              setMonth(11)
            }}
          >
            {t.dayCount(n)}
          </button>
        ))}
      </div>
      <div className="month">
        <IconButton
          icon={ChevronLeft}
          label={t.previousMonth}
          disabled={month === 0}
          onClick={() => setMonth(month - 1)}
        />
        <b aria-live="polite">{f.month(first)}</b>
        <IconButton
          icon={ChevronRight}
          label={t.nextMonth}
          disabled={month === 11}
          onClick={() => setMonth(month + 1)}
        />
      </div>
      <div className="calGrid">
        {t.weekDays.map((name, i) => (
          <span key={i} aria-hidden="true">
            {name}
          </span>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <i key={i} />
        ))}
        {days.map((day, i) => (
          <button
            key={day}
            type="button"
            aria-label={f.date(day, true)}
            aria-pressed={dayClass(day) !== ''}
            className={dayClass(day)}
            disabled={isDisabled(day)}
            onClick={() => pick(day)}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <div className="selRange" role="status">
        {draft.end === null ? t.chooseEnd : `${f.range(draft.start, draft.end)} · ${t.dayCount(count)}`}
      </div>
      <div className="calActions">
        <button type="button" onClick={onCancel}>
          {t.cancel}
        </button>
        <button
          type="button"
          className="export"
          disabled={draft.end === null}
          onClick={() => draft.end !== null && onApply(draft.start, draft.end)}
        >
          {t.apply}
          <Icon icon={Check} size={15} />
        </button>
      </div>
    </>
  )
}
