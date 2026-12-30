import { CircleAlert, CircleCheck, RotateCcw } from 'lucide-react'
import { version } from 'echarts/core'
import { useEffect, useMemo, useReducer, useState } from 'react'
import { ArticlePanel } from './components/ArticlePanel'
import { AllArticles, ArticleReport, Guide, LargeTrend, ShareDetails } from './components/Details'
import { DevicePanel } from './components/DevicePanel'
import { Dialog } from './components/Dialog'
import { FilterBar } from './components/FilterBar'
import { Header } from './components/Header'
import { Icon } from './components/Icon'
import { EmptyMessage, ErrorMessage, Skeleton } from './components/Messages'
import { MetricCards } from './components/MetricCards'
import { SourcePanel } from './components/SourcePanel'
import { TrendPanel } from './components/Trend'
import { daysBetween } from './dates'
import { I18nContext, i18n as languages } from './i18n'
import { initialState, isFiltered, reducer, sortArticles } from './state'
import { useAudience } from './useAudience'
import { useExport } from './useExport'

type DialogView =
  { kind: 'guide' | 'devices' | 'sources' | 'large' | 'all' } | { kind: 'article'; id: string }

export function App() {
  const [state, dispatch] = useReducer(reducer, initialState)
  const [view, setView] = useState<DialogView | null>(null)
  const { filters, granularity, metric, compare, lang, sort, ascending } = state
  const i18n = languages[lang]
  const { t, f } = i18n

  const { data, error, loading, retry } = useAudience(filters, granularity)
  const { toast, exporting, exportCsv } = useExport(filters, i18n)
  const articles = useMemo(
    () => (data ? sortArticles(data.articles, sort, ascending) : []),
    [data, sort, ascending],
  )

  useEffect(() => {
    document.documentElement.lang = lang
    document.title = `Audience · ${t.title}`
  }, [lang, t])

  const selection = [
    f.range(filters.start, filters.end),
    filters.country ? t.country[filters.country] : t.all.country,
    filters.section ? t.section[filters.section] : t.all.section,
    filters.device ? t.device[filters.device] : t.all.device,
  ].join(' · ')

  const openArticle = (id: string) => setView({ kind: 'article', id })

  function dialogContent() {
    if (view?.kind === 'guide') return { title: t.guide, subtitle: t.guideSubtitle, body: <Guide /> }
    if (!view || !data) return null
    switch (view.kind) {
      case 'devices':
        return {
          title: t.deviceModal,
          subtitle: selection,
          body: <ShareDetails data={data} note={t.deviceNote} shares={data.devices} names={t.device} />,
        }
      case 'sources':
        return {
          title: t.sources,
          subtitle: selection,
          body: <ShareDetails data={data} note={t.sourceNote} shares={data.sources} names={t.source} />,
        }
      case 'large':
        return {
          title: t.trend,
          subtitle: selection,
          large: true,
          body: <LargeTrend data={data} metric={metric} compare={compare} />,
        }
      case 'all':
        return {
          title: t.allArticles,
          subtitle: `${t.metrics.views} · ${f.range(data.period.start, data.period.end)}`,
          large: true,
          body: <AllArticles articles={articles} onOpen={openArticle} />,
        }
      case 'article':
        return {
          title: articles.find((article) => article.id === view.id)?.title[lang] ?? view.id,
          subtitle: selection,
          large: true,
          body: <ArticleReport id={view.id} filters={filters} compare={compare} />,
        }
    }
  }
  const dialog = dialogContent()

  return (
    <I18nContext value={i18n}>
      <Header
        exporting={exporting}
        onLang={(value) => dispatch({ type: 'lang', lang: value })}
        onGuide={() => setView({ kind: 'guide' })}
        onExport={() => void exportCsv()}
      />
      <main className="wrap content">
        <section className="titlebar">
          <div>
            <div className="titleLine">
              <h1>{t.title}</h1>
              {isFiltered(filters) && (
                <button type="button" className="undo" onClick={() => dispatch({ type: 'reset' })}>
                  <Icon icon={RotateCcw} size={13} stroke={2} />
                  {t.reset}
                </button>
              )}
            </div>
            <p>{t.comparison(daysBetween(filters.start, filters.end))}</p>
          </div>
          <FilterBar filters={filters} dispatch={dispatch} />
        </section>

        <div className={`results ${loading && data ? 'stale' : ''}`} aria-busy={loading}>
          {error && <ErrorMessage code={error.code} onRetry={retry} />}
          {!data && !error && <Skeleton />}
          {data && (
            <>
              {data.summary.sessions.current === 0 && <EmptyMessage />}
              <MetricCards
                data={data}
                selected={metric}
                onSelect={(value) => dispatch({ type: 'metric', metric: value })}
              />
              <div className="panels">
                <TrendPanel
                  data={data}
                  state={state}
                  dispatch={dispatch}
                  onExpand={() => setView({ kind: 'large' })}
                />
                <DevicePanel
                  data={data}
                  selected={filters.device}
                  onSelect={(device) => dispatch({ type: 'filter', filters: { device } })}
                  onDetails={() => setView({ kind: 'devices' })}
                />
                <ArticlePanel
                  articles={articles}
                  state={state}
                  dispatch={dispatch}
                  onOpen={openArticle}
                  onViewAll={() => setView({ kind: 'all' })}
                />
                <SourcePanel data={data} onDetails={() => setView({ kind: 'sources' })} />
              </div>
            </>
          )}
        </div>
      </main>
      <div className="wrap">
        <footer>
          <span>{t.footer}</span>
          <span>Apache ECharts {version}</span>
        </footer>
      </div>

      {dialog && (
        <Dialog
          title={dialog.title}
          subtitle={dialog.subtitle}
          large={dialog.large}
          onClose={() => setView(null)}
        >
          {dialog.body}
        </Dialog>
      )}
      {toast && (
        <div
          className={`toast ${toast.failed ? 'failed' : ''}`}
          id="toast"
          role={toast.failed ? 'alert' : 'status'}
        >
          <Icon icon={toast.failed ? CircleAlert : CircleCheck} size={17} />
          {toast.text}
        </div>
      )}
    </I18nContext>
  )
}
