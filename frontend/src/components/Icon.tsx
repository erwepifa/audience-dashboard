import type { LucideIcon } from 'lucide-react'
import type { ButtonHTMLAttributes } from 'react'

interface IconProps {
  icon: LucideIcon
  size?: number
  stroke?: number
}

export function Icon({ icon: Glyph, size = 18, stroke = 1.8 }: IconProps) {
  return <Glyph size={size} strokeWidth={stroke} aria-hidden="true" focusable="false" />
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon
  label: string
}

export function IconButton({ icon, label, className = '', ...rest }: IconButtonProps) {
  return (
    <button type="button" className={`iconButton ${className}`} aria-label={label} title={label} {...rest}>
      <Icon icon={icon} size={17} />
    </button>
  )
}
