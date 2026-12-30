import { Maximize2 } from 'lucide-react'
import { useMemo, type Dispatch } from 'react'
import type { Audience, Granularity, Point } from '../api'
import type { TrendData } from '../charts/trend'
import { TrendChart } from '../charts/TrendChart'
import { daysBetween } from '../dates'
import { useI18n } from '../i18n'
import type { Action, Metric, State } from '../state'
import { IconButton } from './Icon'
import { OptionList } from './OptionList'
import { Popover } from './Popover'

export function useTrendData(data: Audience, metric: Metric, compare: boolean): TrendData {
  return useMemo(() => {
    const toPoint = (point: Point) => ({ start: point.start, end: point.end, value: point[metric] })
    return {
      metric,
      compare,
      granularity: data.filters.granularity,
      current: data.trend.map((pair) => toPoint(pair.current)),
      previous: data.trend.map((pair) => toPoint(pair.previous)),
    }
  }, [data, metric, compare])
}

interface LegendProps {
  label: string
  compare: boolean
  /** Absent : la légende est seulement lue (vue agrandie et fiche article). */
  onToggle?: () => void
  title?: string
}

export function Legend({ label, compare, onToggle, title }: LegendProps) {
  const { t } = useI18n()
  return (
    <div className="legend">
      <span>
        <i />
        {label}
      </span>
      {onToggle && (
        <button
          type="button"
          className={compare ? '' : 'muted'}
          aria-pressed={compare}
          title={title}
          onClick={onToggle}
        >
          <i />
          {t.previousPeriod}
        </button>
      )}
      {!onToggle && compare && (
        <span className="old">
          <i />
          {t.previousPeriod}
        </span>
      )}
    </div>
  )
}

export function useLegendLabel(metric: Metric): string {
  const { t } = useI18n()
  return metric === 'avg_session_seconds' ? t.sessionDuration : t.metrics[metric]
}

interface TrendPanelProps {
  data: Audience
  state: State
  dispatch: Dispatch<Action>
  onExpand: () => void
}

export function TrendPanel({ data, state, dispatch, onExpand }: TrendPanelProps) {
  const { t, f } = useI18n()
  const { metric, compare, granularity, filters } = state
  const trend = useTrendData(data, metric, compare)
  const legend = useLegendLabel(metric)
  const options: { value: Granularity; label: string }[] = [
    { value: 'day', label: t.daily },
    { value: 'week', label: t.weekly },
  ]
  return (
    <section className="panel evolution">
      <div className="panelHead">
        <h2>{t.trend}</h2>
        <div className="chartTools">
          <Popover
            id="interval"
            kind="menu"
            name={t.granularity}
            label={granularity === 'day' ? t.daily : t.weekly}
            buttonClass="short"
            panelClass="selectMenu"
            alignRight
            disabled={daysBetween(filters.start, filters.end) <= 7}
          >
            {(close) => (
              <OptionList
                options={options}
                selected={granularity}
                onSelect={(value) => {
                  dispatch({ type: 'granularity', granularity: value })
                  close()
                }}
              />
            )}
          </Popover>
          <IconButton icon={Maximize2} label={t.expand} onClick={onExpand} />
        </div>
      </div>
      <Legend
        label={legend}
        compare={compare}
        title={f.range(data.previous_period.start, data.previous_period.end)}
        onToggle={() => dispatch({ type: 'toggleCompare' })}
      />
      <TrendChart id="trend" name={t.metrics[metric]} data={trend} />
    </section>
  )
}
