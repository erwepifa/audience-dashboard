import { useCallback } from 'react'
import { EChart } from './EChart'
import { gradient } from './theme'

interface SparklineProps {
  /** À mémoriser côté appelant. */
  values: (number | null)[]
  color: string
}

const MAX_POINTS = 30

export function Sparkline({ values, color }: SparklineProps) {
  const option = useCallback(() => {
    // Au-delà de 30 jours, on ne garde qu'un point sur deux ou trois : le dessin reste lisible.
    const every = Math.ceil(values.length / MAX_POINTS)
    return {
      animationDuration: 400,
      grid: { left: 2, top: 4, right: 2, bottom: 3 },
      xAxis: { show: false, type: 'category', boundaryGap: false },
      yAxis: {
        show: false,
        type: 'value',
        scale: true,
        min: ({ min, max }: { min: number; max: number }) => min - (max - min) * 0.12,
        max: ({ max }: { max: number }) => max,
      },
      series: [
        {
          type: 'line',
          data: every > 1 ? values.filter((_, i) => i % every === 0) : values,
          smooth: 0.34,
          showSymbol: values.length === 1,
          symbol: 'circle',
          symbolSize: 4,
          silent: true,
          itemStyle: { color },
          lineStyle: { width: 1.9, color, cap: 'round' },
          areaStyle: { opacity: 1, color: gradient(`${color}47`, `${color}01`) },
        },
      ],
    }
  }, [values, color])
  return <EChart className="spark" aria-hidden="true" option={option} />
}
