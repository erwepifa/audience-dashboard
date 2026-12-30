import { Info, RotateCcw } from 'lucide-react'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { Audience, Device } from '../api'
import { EChart } from '../charts/EChart'
import type { EChartsType } from '../charts/echarts'
import { DEVICE_COLORS } from '../charts/theme'
import { useI18n } from '../i18n'
import { IconButton } from './Icon'

interface DevicePanelProps {
  data: Audience
  selected: Device | null
  onSelect: (device: Device | null) => void
  onDetails: () => void
}

export function DevicePanel({ data, selected, onSelect, onDetails }: DevicePanelProps) {
  const { t, f } = useI18n()
  const { devices, summary } = data
  const [hovered, setHovered] = useState<Device | null>(null)
  const chart = useRef<EChartsType | null>(null)

  const toggle = (device: Device) => onSelect(device === selected ? null : device)
  const latestToggle = useRef(toggle)
  useLayoutEffect(() => {
    latestToggle.current = toggle
  })

  const option = useCallback(() => {
    const slices = devices
      .filter((device) => device.sessions.current > 0)
      .map(({ code, sessions }) => ({
        name: code,
        value: sessions.current,
        itemStyle: { color: DEVICE_COLORS[code] },
      }))
    return {
      tooltip: { show: false },
      series: [
        {
          type: 'pie',
          radius: ['67%', '94%'],
          startAngle: 90,
          clockwise: true,
          padAngle: slices.length === 1 ? 0 : 1.5,
          showEmptyCircle: true,
          emptyCircleStyle: { color: '#f1f4f3' },
          emphasis: { scale: true, scaleSize: 4 },
          itemStyle: { borderRadius: 3 },
          label: { show: false },
          labelLine: { show: false },
          data: slices,
          animationType: 'expansion',
          animationDuration: 600,
        },
      ],
    }
  }, [devices])

  const onReady = useCallback((instance: EChartsType) => {
    chart.current = instance
    instance.on('mouseover', (event) => setHovered(event.name as Device))
    instance.on('mouseout', () => setHovered(null))
    instance.on('click', (event) => latestToggle.current(event.name as Device))
  }, [])

  const highlight = (device: Device) => {
    setHovered(device)
    chart.current?.dispatchAction({ type: 'highlight', seriesIndex: 0, name: device })
  }
  const clear = () => {
    setHovered(null)
    chart.current?.dispatchAction({ type: 'downplay', seriesIndex: 0 })
  }

  const active = devices.find(({ code, sessions }) => code === hovered && sessions.current > 0)
  return (
    <section className="panel devices">
      <div className="panelHead">
        <h2>{t.devices}</h2>
        {selected === null ? (
          <IconButton icon={Info} label={t.deviceDetails} onClick={onDetails} />
        ) : (
          <IconButton icon={RotateCcw} label={t.all.device} onClick={() => onSelect(null)} />
        )}
      </div>
      <div className="donutBody">
        <div className="wheel">
          <EChart id="ring" aria-hidden="true" option={option} onReady={onReady} />
          <div className="wheelCenter">
            <b>{active ? f.percent(active.share_pct) : f.short(summary.sessions.current)}</b>
            <span>{active ? t.device[active.code] : t.sessions}</span>
          </div>
        </div>
        <div className="deviceList">
          {devices.map(({ code, sessions, share_pct }) => (
            <button
              key={code}
              type="button"
              className={`device ${active?.code === code ? 'hover' : ''}`}
              aria-pressed={code === selected}
              title={`${code === selected ? t.all.device : t.device[code]} · ${f.number(sessions.current)} ${t.sessions}`}
              onClick={() => toggle(code)}
              onMouseEnter={() => highlight(code)}
              onMouseLeave={clear}
              onFocus={() => highlight(code)}
              onBlur={clear}
            >
              <div>
                <i className="dot" style={{ background: DEVICE_COLORS[code] }} />
                {t.device[code]}
              </div>
              <strong>{f.percent(share_pct)}</strong>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
