import { Info, Link2, Mail, MousePointerClick, Search, Share2, type LucideIcon } from 'lucide-react'
import { useCallback } from 'react'
import type { Audience, Source } from '../api'
import { EChart } from '../charts/EChart'
import { SOURCE_COLORS, tooltipStyle } from '../charts/theme'
import { useI18n } from '../i18n'
import { Icon, IconButton } from './Icon'

const ICONS: Record<Source, LucideIcon> = {
  organic: Search,
  direct: MousePointerClick,
  social: Share2,
  referral: Link2,
  newsletter: Mail,
}

export function SourcePanel({ data, onDetails }: { data: Audience; onDetails: () => void }) {
  const { t, f } = useI18n()
  const { sources } = data

  const option = useCallback(
    () => ({
      grid: { left: 0, right: 0, bottom: 0, top: 0 },
      xAxis: {
        type: 'value',
        min: 0,
        max: Math.max(1, ...sources.map((source) => source.sessions.current)) * 1.03,
        show: false,
      },
      yAxis: {
        type: 'category',
        inverse: true,
        show: false,
        data: sources.map(({ code }) => t.source[code]),
      },
      series: [
        {
          type: 'bar',
          barWidth: 12,
          data: sources.map(({ code, sessions }) => ({
            value: sessions.current,
            itemStyle: { color: SOURCE_COLORS[code] },
          })),
          showBackground: true,
          backgroundStyle: { color: '#f1f4f3', borderRadius: 4 },
          itemStyle: { borderRadius: 4 },
          emphasis: { itemStyle: { color: '#046459' } },
        },
      ],
      tooltip: {
        ...tooltipStyle,
        trigger: 'axis',
        axisPointer: { type: 'none' },
        formatter: (items: { dataIndex: number }[]) => {
          const source = sources[items[0]?.dataIndex ?? 0]
          if (!source) return ''
          return `<b>${t.source[source.code]}</b><br>${f.number(source.sessions.current)} ${t.sessions}`
        },
      },
    }),
    [sources, t, f],
  )

  return (
    <section className="panel traffic">
      <div className="panelHead">
        <h2>{t.sources}</h2>
        <IconButton icon={Info} label={t.sourceDetails} onClick={onDetails} />
      </div>
      <div className="barFrame">
        <div className="sources">
          {sources.map(({ code, sessions }) => (
            <div key={code} title={`${f.number(sessions.current)} ${t.sessions}`}>
              <Icon icon={ICONS[code]} size={16} />
              <span>{t.source[code]}</span>
            </div>
          ))}
        </div>
        <EChart id="bars" aria-hidden="true" option={option} />
        <div className="percents">
          {sources.map(({ code, sessions, share_pct }) => (
            <b key={code} title={`${f.number(sessions.current)} ${t.sessions}`}>
              <span className="srOnly">{t.source[code]} : </span>
              {f.percent(share_pct)}
            </b>
          ))}
        </div>
      </div>
    </section>
  )
}
