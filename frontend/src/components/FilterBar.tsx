import { CalendarDays, Globe2, Layers3, MonitorSmartphone, type LucideIcon } from 'lucide-react'
import type { Dispatch } from 'react'
import { COUNTRIES, DEVICES, SECTIONS, type Filters } from '../api'
import { useI18n } from '../i18n'
import type { Action, Dimension } from '../state'
import { Calendar } from './Calendar'
import { OptionList } from './OptionList'
import { Popover } from './Popover'

interface FilterBarProps {
  filters: Filters
  dispatch: Dispatch<Action>
}

export function FilterBar({ filters, dispatch }: FilterBarProps) {
  const { t, f } = useI18n()

  function menu<Code extends string>(
    key: Dimension,
    icon: LucideIcon,
    codes: readonly Code[],
    names: Record<Code, string>,
    selected: Code | null,
  ) {
    const options = [
      { value: null, label: t.all[key] },
      ...codes.map((code) => ({ value: code, label: names[code] })),
    ]
    return (
      <Popover
        id={key}
        kind="menu"
        icon={icon}
        name={t.filterNames[key]}
        label={selected === null ? t.all[key] : names[selected]}
        buttonClass={selected === null ? '' : 'applied'}
        panelClass="selectMenu"
      >
        {(close) => (
          <OptionList<Code | null>
            options={options}
            selected={selected}
            onSelect={(value) => {
              dispatch({ type: 'filter', filters: { [key]: value } })
              close()
            }}
          />
        )}
      </Popover>
    )
  }

  return (
    <div className="filters">
      <Popover
        id="date"
        kind="dialog"
        icon={CalendarDays}
        name={t.calendar}
        label={f.range(filters.start, filters.end)}
        panelClass="calendar"
      >
        {(close) => (
          <Calendar
            start={filters.start}
            end={filters.end}
            onCancel={close}
            onApply={(start, end) => {
              dispatch({ type: 'dates', start, end })
              close()
            }}
          />
        )}
      </Popover>
      {menu('country', Globe2, COUNTRIES, t.country, filters.country)}
      {menu('section', Layers3, SECTIONS, t.section, filters.section)}
      {menu('device', MonitorSmartphone, DEVICES, t.device, filters.device)}
    </div>
  )
}
