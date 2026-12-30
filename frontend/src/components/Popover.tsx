import { ChevronDown, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'

/** Place le panneau sous son bouton, ou au-dessus s'il manque de place, sans sortir de l'écran. */
function place(panel: HTMLElement, button: HTMLElement, alignRight: boolean) {
  const anchor = button.getBoundingClientRect()
  const { offsetWidth: width, offsetHeight: height } = panel
  const above = anchor.bottom + height > window.innerHeight - 12 && anchor.top > height + 12
  const top = above ? anchor.top - height - 7 : anchor.bottom + 7
  let left = alignRight ? anchor.right - width : anchor.left
  if (window.innerWidth < 620) left = (window.innerWidth - width) / 2
  panel.style.left = `${Math.max(10, Math.min(window.innerWidth - width - 10, left))}px`
  panel.style.top = `${Math.max(8, Math.min(window.innerHeight - height - 8, top))}px`
}

interface PopoverProps {
  id: string
  label: string
  /** Nom du réglage, lu avant la valeur par les lecteurs d'écran. */
  name: string
  kind: 'menu' | 'dialog'
  icon?: LucideIcon
  buttonClass?: string
  panelClass: string
  disabled?: boolean
  alignRight?: boolean
  children: (close: () => void) => ReactNode
}

/** Bouton de filtre et son panneau flottant : clavier, Échap et clic à l'extérieur compris. */
export function Popover(props: PopoverProps) {
  const { id, label, name, kind, icon, buttonClass = '', panelClass, disabled, alignRight = false } = props
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  const close = useCallback(() => setOpen(false), [])

  useLayoutEffect(() => {
    const box = panel.current
    const anchor = button.current
    if (!open || !box || !anchor) return
    const update = () => place(box, anchor, alignRight)
    update()
    const first =
      box.querySelector<HTMLElement>('button.on') ?? box.querySelector<HTMLElement>('button:enabled')
    first?.focus({ preventScroll: true })
    const observer = new ResizeObserver(update)
    observer.observe(box)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update)
    }
  }, [open, alignRight])

  useEffect(() => {
    if (!open) return
    const anchor = button.current
    const closeOutside = (event: Event) => {
      const target = event.target as Node
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close()
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const items = [...(panel.current?.querySelectorAll<HTMLElement>('button:enabled') ?? [])]
        const index = items.indexOf(document.activeElement as HTMLElement)
        const next = event.key === 'ArrowDown' ? index + 1 : Math.max(index, 0) - 1
        items.at(next % items.length)?.focus()
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
      document.removeEventListener('keydown', onKey)
      // Le panneau a disparu avec le focus : on le rend au bouton, sauf s'il est déjà parti ailleurs.
      if (document.activeElement === document.body) anchor?.focus({ preventScroll: true })
    }
  }, [open, close])

  return (
    <>
      <button
        ref={button}
        type="button"
        id={`f-${id}`}
        className={`filter ${buttonClass}`}
        aria-haspopup={kind}
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        {icon && <Icon icon={icon} size={17} />}
        <span>
          <span className="srOnly">{name} : </span>
          {label}
        </span>
        <Icon icon={ChevronDown} size={icon ? 15 : 14} />
      </button>
      {open &&
        createPortal(
          <div ref={panel} id="popup" className={panelClass} role={kind} aria-label={name}>
            {props.children(close)}
          </div>,
          document.body,
        )}
    </>
  )
}
