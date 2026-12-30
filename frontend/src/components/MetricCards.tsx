import { Clock3, Eye, MousePointer2, UsersRound, type LucideIcon } from 'lucide-react'
import { useMemo } from 'react'
import type { Audience } from '../api'
import { Sparkline } from '../charts/Sparkline'
import { useI18n } from '../i18n'
import { METRICS, type Metric } from '../state'
import { Icon } from './Icon'
import { Variation } from './Variation'

const ICONS: Record<Metric, LucideIcon> = {
  visitors: UsersRound,
  views: Eye,
  avg_session_seconds: Clock3,
  bounce_pct: MousePointer2,
}

interface MetricCardProps {
  metric: Metric
  data: Audience
  active: boolean
  onSelect: () => void
}

function MetricCard({ metric, data, active, onSelect }: MetricCardProps) {
  const { t, f } = useI18n()
  const { current, previous, change_pct } = data.summary[metric]
  const values = useMemo(() => data.daily.map((point) => point[metric]), [data, metric])
  const color = metric === 'bounce_pct' ? '#ed9654' : '#169787'
  return (
    <button
      type="button"
      className={`metric ${active ? 'active' : ''}`}
      aria-pressed={active}
      title={`${t.definitions[metric]} ${t.previousPeriod} · ${f.metric(previous, metric)}`}
      onClick={onSelect}
    >
      <span className="kLabel">
        <Icon icon={ICONS[metric]} size={18} stroke={1.95} />
        {t.metrics[metric]}
      </span>
      <span className="kNumber">{f.metric(current, metric)}</span>
      <span className="kChange">
        <Variation value={change_pct} lowerIsBetter={metric === 'bounce_pct'} />
      </span>
      <Sparkline values={values} color={active ? '#76eed2' : color} />
    </button>
  )
}

interface MetricCardsProps {
  data: Audience
  selected: Metric
  onSelect: (metric: Metric) => void
}

export function MetricCards({ data, selected, onSelect }: MetricCardsProps) {
  return (
    <div className="kpis">
      {METRICS.map((metric) => (
        <MetricCard
          key={metric}
          metric={metric}
          data={data}
          active={metric === selected}
          onSelect={() => onSelect(metric)}
        />
      ))}
    </div>
  )
}
