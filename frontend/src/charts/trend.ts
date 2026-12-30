import type { EChartsCoreOption } from 'echarts/core'
import type { Granularity } from '../api'
import type { I18n } from '../i18n'
import type { Metric } from '../state'
import { gradient, PAST, TEAL, tooltipStyle } from './theme'

export interface TrendPoint {
  start: string
  end: string
  value: number | null
}

export interface TrendData {
  metric: Metric
  granularity: Granularity
  current: TrendPoint[]
  previous: TrendPoint[]
  compare: boolean
}

const isNumber = (value: number | null): value is number => value !== null

/** Graduations régulières : depuis 0 pour les compteurs, resserrées pour les durées et les taux. */
export function axisBounds(metric: Metric, values: (number | null)[]) {
  const known = values.filter(isNumber)
  const max = Math.max(0, ...known)
  if (metric === 'visitors' || metric === 'views') {
    const step = 10 ** Math.floor(Math.log10(Math.max(max / 5, 1)))
    const interval =
      [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 10, 12]
        .map((n) => n * step)
        .find((n) => Number.isInteger(n) && 5 * n >= max * 1.04) ?? 12 * step
    return { min: 0, max: interval * 5, interval }
  }
  const spacing = metric === 'avg_session_seconds' ? 10 : 2
  const lowest = known.length ? Math.min(...known) : 0
  const min = Math.max(0, Math.floor((lowest - spacing * 0.4) / spacing) * spacing)
  const interval = Math.max(1, Math.ceil((max + spacing * 0.4 - min) / spacing / 5)) * spacing
  if (metric === 'bounce_pct' && min + 5 * interval > 100) return { min: 0, max: 100, interval: 20 }
  return { min, max: min + 5 * interval, interval }
}

/** Positions des dates affichées sous l'axe : la première, la dernière et un nombre qui tient en largeur. */
export function visibleTicks(length: number, width: number, granularity: Granularity): Set<number> {
  const room = Math.floor((width - 48) / (granularity === 'week' ? 110 : 86))
  const count = Math.max(2, Math.min(length, room))
  return new Set(Array.from({ length: count }, (_, i) => Math.round((i * (length - 1)) / (count - 1))))
}

/** Un point entouré de trous ne dessine aucune ligne : il faut alors montrer les symboles. */
const hasIsolatedPoint = (points: TrendPoint[]) =>
  points.some(
    ({ value }, i) =>
      value !== null && (points[i - 1]?.value ?? null) === null && (points[i + 1]?.value ?? null) === null,
  )

function line(points: TrendPoint[], past: boolean) {
  const color = past ? PAST : TEAL
  const width = past ? 2.15 : 3.1
  return {
    type: 'line',
    name: past ? 'previous' : 'current',
    data: points.map((point) => point.value),
    connectNulls: false,
    showSymbol: points.length < 3 || hasIsolatedPoint(points),
    symbol: 'circle',
    symbolSize: 8,
    smooth: 0.31,
    smoothMonotone: 'x',
    lineStyle: { color, width, type: past ? [5, 6] : 'solid', cap: 'round' },
    itemStyle: { color, borderWidth: 2, borderColor: '#fff' },
    areaStyle: past ? undefined : { opacity: 1, color: gradient('#2ab89147', '#56c2a504') },
    z: past ? 2 : 4,
    emphasis: { scale: 1.4, lineStyle: { width } },
    animationDuration: 650,
  }
}

export function trendOption(data: TrendData, { t, f }: I18n, width: number): EChartsCoreOption {
  const { metric, granularity, current, previous, compare } = data
  const weekly = granularity === 'week'
  const ticks = visibleTicks(current.length, width, granularity)
  const shown = compare ? [...current, ...previous] : current

  const row = (point: TrendPoint, color: string) =>
    `<div class="tiprow"><span><i style="background:${color}"></i>${f.range(point.start, point.end, false)}</span><b>${f.metric(point.value, metric)}</b></div>`

  const formatter = (items: { dataIndex: number }[]) => {
    const index = items[0]?.dataIndex ?? 0
    const now = current[index]
    const before = previous[index]
    return (
      `<strong>${t.metrics[metric]}</strong>` +
      (now ? row(now, '#70E3BD') : '') +
      (compare && before ? row(before, '#B3C3D7') : '')
    )
  }

  let left = width < 495 ? 43 : 53
  if (metric === 'avg_session_seconds') left = 50
  if (weekly) left = 54

  return {
    grid: {
      left,
      top: 15,
      right: weekly ? 48 : width < 495 ? 27 : 30,
      bottom: 34,
      outerBoundsMode: 'none',
    },
    tooltip: {
      ...tooltipStyle,
      trigger: 'axis',
      order: 'seriesAsc',
      axisPointer: { type: 'line', lineStyle: { type: 'dashed', width: 1, color: '#719e98' } },
      formatter,
    },
    xAxis: {
      type: 'category',
      data: current.map((point) => point.start),
      boundaryGap: current.length === 1,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        fontFamily: 'DM Sans',
        fontSize: 12,
        color: '#697479',
        margin: 15,
        interval: (index: number) => ticks.has(index),
        formatter: (start: string, index: number) =>
          weekly ? f.range(start, current[index]?.end ?? start, false) : f.date(start),
      },
    },
    yAxis: {
      type: 'value',
      ...axisBounds(
        metric,
        shown.map((point) => point.value),
      ),
      splitLine: { lineStyle: { color: '#e4e9e9', type: [4, 4] } },
      axisLabel: {
        color: '#717B80',
        margin: 12,
        fontSize: 12,
        formatter: (value: number) => f.axis(value, metric),
      },
    },
    series: [line(current, false), ...(compare ? [line(previous, true)] : [])],
  }
}

/** Résumé lu par les lecteurs d'écran à la place du dessin. */
export function trendLabel(name: string, { metric, current }: TrendData, { t, f }: I18n): string {
  const first = current[0]
  const last = current.at(-1)
  const period = first && last ? f.range(first.start, last.end) : ''
  const values = current.map((point) => point.value).filter(isNumber)
  if (!values.length) return `${name}, ${period}. ${t.noData}.`
  return `${name}, ${period}. ${t.minimum} ${f.metric(Math.min(...values), metric)}, ${t.maximum} ${f.metric(Math.max(...values), metric)}.`
}
