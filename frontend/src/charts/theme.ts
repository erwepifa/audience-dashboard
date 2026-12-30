import type { Device, Source } from '../api'
import { echarts } from './echarts'

export const TEAL = '#00796e'
export const PAST = '#9ba7ba'

export const DEVICE_COLORS: Record<Device, string> = {
  mobile: '#00796e',
  desktop: '#79d5b9',
  tablet: '#ffb467',
}

export const SOURCE_COLORS: Record<Source, string> = {
  organic: '#00796E',
  direct: '#18A28B',
  social: '#50bba4',
  referral: '#82CFBB',
  newsletter: '#B1E4D6',
}

export const gradient = (from: string, to: string) =>
  new echarts.graphic.LinearGradient(0, 0, 0, 1, [
    { offset: 0, color: from },
    { offset: 1, color: to },
  ])

export const tooltipStyle = {
  confine: true,
  borderWidth: 0,
  padding: [11, 14],
  backgroundColor: '#112f30',
  textStyle: { fontFamily: 'DM Sans', color: '#ffffff', fontSize: 13 },
  extraCssText:
    'box-shadow:0 6px 25px #0B29252B;border-radius:10px;font-variant-numeric:tabular-nums;line-height:1.55;pointer-events:none',
  transitionDuration: 0.09,
}
