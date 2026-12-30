import { Check } from 'lucide-react'
import { Icon } from './Icon'

interface OptionListProps<Value> {
  options: { value: Value; label: string }[]
  selected: Value
  onSelect: (value: Value) => void
}

export function OptionList<Value extends string | null>(props: OptionListProps<Value>) {
  return props.options.map(({ value, label }) => {
    const active = value === props.selected
    return (
      <button
        key={value ?? 'all'}
        type="button"
        role="menuitemradio"
        aria-checked={active}
        className={`option ${active ? 'on' : ''}`}
        onClick={() => props.onSelect(value)}
      >
        {label}
        {active && <Icon icon={Check} size={17} stroke={2} />}
      </button>
    )
  })
}
