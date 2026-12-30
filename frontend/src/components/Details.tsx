import { ChevronRight } from 'lucide-react'
import { useMemo } from 'react'
import type { Article, Audience, Filters, Share } from '../api'
import type { TrendData } from '../charts/trend'
import { TrendChart } from '../charts/TrendChart'
import { useI18n } from '../i18n'
import { METRICS, type Metric } from '../state'
import { useArticle } from '../useAudience'
import { Cover } from './Cover'
import { Icon } from './Icon'
import { ErrorMessage } from './Messages'
import { Legend, useLegendLabel, useTrendData } from './Trend'
import { Variation } from './Variation'

export function Guide() {
  const { t } = useI18n()
  return (
    <>
      <p className="note">{t.guideIntro}</p>
      {METRICS.map((metric) => (
        <p key={metric} className="def">
          <b>{t.metrics[metric]}</b>
          {t.definitions[metric]}
        </p>
      ))}
      <p className="note">{t.guideOutro}</p>
    </>
  )
}

interface ShareDetailsProps<Code extends string> {
  data: Audience
  note: string
  shares: Share<Code>[]
  names: Record<Code, string>
}

export function ShareDetails<Code extends string>({ data, note, shares, names }: ShareDetailsProps<Code>) {
  const { t, f } = useI18n()
  return (
    <>
      <p className="note">{note}</p>
      <div className="detailList">
        {shares.map(({ code, sessions, share_pct }) => (
          <div key={code}>
            <span>{names[code]}</span>
            <b>{f.number(sessions.current)}</b>
            <span>{f.percent(share_pct)}</span>
            <Variation value={sessions.change_pct} />
          </div>
        ))}
      </div>
      <p className="note">
        {f.number(data.summary.sessions.current)} {t.sessions} · {t.comparison(data.period.days)}
      </p>
    </>
  )
}

interface LargeTrendProps {
  data: Audience
  metric: Metric
  compare: boolean
}

export function LargeTrend({ data, metric, compare }: LargeTrendProps) {
  const { t } = useI18n()
  const trend = useTrendData(data, metric, compare)
  return (
    <>
      <Legend label={useLegendLabel(metric)} compare={compare} />
      <TrendChart id="bigTrend" name={t.metrics[metric]} data={trend} />
      <p className="note">{t.definitions[metric]}</p>
    </>
  )
}

interface AllArticlesProps {
  articles: Article[]
  onOpen: (id: string) => void
}

export function AllArticles({ articles, onOpen }: AllArticlesProps) {
  const { lang, t, f } = useI18n()
  return (
    <div className="longlist">
      {articles.map((article, i) => (
        <button key={article.id} type="button" onClick={() => onOpen(article.id)}>
          <span className="rank">{i + 1}</span>
          <Cover id={article.id} />
          <span>
            {article.title[lang]}
            <small>{t.section[article.section]}</small>
          </span>
          <b>{f.number(article.views.current)}</b>
          <Icon icon={ChevronRight} size={15} />
        </button>
      ))}
    </div>
  )
}

interface ArticleReportProps {
  id: string
  filters: Filters
  compare: boolean
}

export function ArticleReport({ id, filters, compare }: ArticleReportProps) {
  const { lang, t, f } = useI18n()
  const { data, error, loading, retry } = useArticle(id, filters)
  const trend = useMemo<TrendData>(() => {
    const toPoint = ({ date, views }: { date: string; views: number }) => ({
      start: date,
      end: date,
      value: views,
    })
    return {
      metric: 'views',
      granularity: 'day',
      compare,
      current: data?.daily.map((pair) => toPoint(pair.current)) ?? [],
      previous: data?.daily.map((pair) => toPoint(pair.previous)) ?? [],
    }
  }, [data, compare])

  if (error) return <ErrorMessage code={error.code} onRetry={retry} />
  if (loading || !data) {
    return (
      <div className="reportLoading skeleton" role="status">
        <span className="srOnly">{t.loading}</span>
      </div>
    )
  }
  return (
    <>
      <div className="reportHighlights">
        <span>{t.section[data.article.section]}</span>
        <b>
          {f.number(data.views.current)} {t.metrics.views.toLowerCase()}
        </b>
        <Variation value={data.views.change_pct} />
        <span>
          {t.headings.read} {f.duration(data.avg_read_seconds.current)}
        </span>
      </div>
      <Legend label={t.metrics.views} compare={compare} />
      <TrendChart id="bigTrend" name={data.article.title[lang]} data={trend} />
      <p className="note">{t.dailyViews}</p>
    </>
  )
}
