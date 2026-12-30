import type { EChartsCoreOption } from 'echarts/core'
import { useEffect, useLayoutEffect, useRef, type HTMLAttributes } from 'react'
import { echarts, type EChartsType } from './echarts'

interface EChartProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** Doit être mémorisée : le graphique est redessiné quand la fonction change. */
  option: (width: number) => EChartsCoreOption
  /** Appelée une fois, à la création : sert à brancher les événements. */
  onReady?: (chart: EChartsType) => void
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const withDefaults = (option: EChartsCoreOption, animate: boolean): EChartsCoreOption => ({
  textStyle: { fontFamily: 'DM Sans', fontSize: 12 },
  animationDuration: 510,
  animationEasing: 'cubicOut',
  ...option,
  animation: animate && !reducedMotion(),
})

/** Relie React à ECharts : création, mise à jour, redimensionnement et destruction. */
export function EChart({ option, onReady, ...rest }: EChartProps) {
  const element = useRef<HTMLDivElement>(null)
  const chart = useRef<EChartsType | null>(null)
  const latestOption = useRef(option)
  const latestOnReady = useRef(onReady)

  useLayoutEffect(() => {
    latestOption.current = option
  }, [option])

  useEffect(() => {
    const node = element.current
    if (!node) return
    const instance = echarts.init(node, null, {
      renderer: 'canvas',
      devicePixelRatio: Math.max(Math.min(window.devicePixelRatio, 3), 1.5),
    })
    chart.current = instance
    latestOnReady.current?.(instance)

    let width = node.clientWidth
    const observer = new ResizeObserver(() => {
      if (!node.clientWidth) return
      instance.resize({ animation: { duration: 0 } })
      if (node.clientWidth === width) return
      width = node.clientWidth
      // Le nombre d'étiquettes dépend de la largeur : on recalcule l'option, sans animation.
      instance.setOption(withDefaults(latestOption.current(width), false), true)
    })
    observer.observe(node)
    return () => {
      observer.disconnect()
      instance.dispose()
      chart.current = null
    }
  }, [])

  useEffect(() => {
    const node = element.current
    if (!node) return
    chart.current?.setOption(withDefaults(option(node.clientWidth), true), true)
  }, [option])

  return <div ref={element} {...rest} />
}
