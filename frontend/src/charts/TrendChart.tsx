import { useCallback } from 'react'
import { useI18n } from '../i18n'
import { EChart } from './EChart'
import { trendLabel, trendOption, type TrendData } from './trend'

interface TrendChartProps {
  id: string
  name: string
  /** À mémoriser côté appelant, sinon la courbe est redessinée à chaque rendu. */
  data: TrendData
}

export function TrendChart({ id, name, data }: TrendChartProps) {
  const i18n = useI18n()
  const option = useCallback((width: number) => trendOption(data, i18n, width), [data, i18n])
  return <EChart id={id} role="img" aria-label={trendLabel(name, data, i18n)} option={option} />
}
