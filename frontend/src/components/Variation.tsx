import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { useI18n } from '../i18n'
import { Icon } from './Icon'

interface VariationProps {
  value: number | null
  /** Pour le taux de rebond : une baisse est une bonne nouvelle. */
  lowerIsBetter?: boolean
}

export function Variation({ value, lowerIsBetter = false }: VariationProps) {
  const { f } = useI18n()
  // Une variation qui s'affiche « 0,0 % » n'a ni sens ni couleur.
  if (value === null || Math.abs(value) < 0.05) {
    return <span className="delta flat">{f.percent(value === null ? null : 0)}</span>
  }
  const rising = value > 0
  return (
    <span className={`delta ${rising === lowerIsBetter ? 'down' : 'up'}`}>
      <Icon icon={rising ? ArrowUpRight : ArrowDownRight} size={14} stroke={2.4} />
      <span className="srOnly">{rising ? '+' : '−'}</span>
      {f.percent(Math.abs(value))}
    </span>
  )
}
