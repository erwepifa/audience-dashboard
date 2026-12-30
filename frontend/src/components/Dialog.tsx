import { X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, type MouseEvent, type ReactNode } from 'react'
import { useI18n } from '../i18n'
import { IconButton } from './Icon'

interface DialogProps {
  title: string
  subtitle: string
  large?: boolean
  onClose: () => void
  children: ReactNode
}

/** Fenêtre native : le navigateur gère Échap et garde le focus à l'intérieur. */
export function Dialog({ title, subtitle, large = false, onClose, children }: DialogProps) {
  const { t } = useI18n()
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)

  // Ouverte avant les effets des enfants : un graphique a besoin d'une fenêtre visible pour se mesurer.
  useLayoutEffect(() => {
    const node = dialog.current
    const opener = document.activeElement
    node?.showModal()
    return () => {
      node?.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])

  // Quand le contenu change (liste → article), on repart du haut, sur le bouton de fermeture.
  useEffect(() => {
    dialog.current?.querySelector<HTMLElement>('.modalHead button')?.focus({ preventScroll: true })
    if (body.current) body.current.scrollTop = 0
  }, [title])

  const closeOnBackdrop = (event: MouseEvent) => {
    if (event.target !== dialog.current) return
    const box = dialog.current.getBoundingClientRect()
    const inside =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom
    if (!inside) onClose()
  }

  return (
    <dialog
      ref={dialog}
      id="modal"
      className={large ? 'big' : ''}
      aria-labelledby="modalTitle"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={closeOnBackdrop}
    >
      <div className="modalHead">
        <div>
          <h2 id="modalTitle">{title}</h2>
          <p>{subtitle}</p>
        </div>
        <IconButton icon={X} label={t.close} onClick={onClose} />
      </div>
      <div className="modalBody" ref={body}>
        {children}
      </div>
    </dialog>
  )
}
