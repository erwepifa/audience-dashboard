import { CircleAlert, RotateCcw } from 'lucide-react'
import { errorText, useI18n } from '../i18n'
import { Icon } from './Icon'

export function ErrorMessage({ code, onRetry }: { code: string; onRetry: () => void }) {
  const { t } = useI18n()
  return (
    <section className="panel message" role="alert">
      <Icon icon={CircleAlert} size={26} />
      <h2>{t.errorTitle}</h2>
      <p>{errorText(t, code)}</p>
      <button type="button" className="export" onClick={onRetry}>
        <Icon icon={RotateCcw} size={15} stroke={2} />
        {t.retry}
      </button>
    </section>
  )
}

export function EmptyMessage() {
  const { t } = useI18n()
  return (
    <p className="panel notice" role="status">
      <b>{t.emptyTitle}</b> {t.emptyText}
    </p>
  )
}

/** Silhouette de la page, affichée seulement au premier chargement. */
export function Skeleton() {
  const { t } = useI18n()
  return (
    <div role="status">
      <span className="srOnly">{t.loading}</span>
      <div className="kpis">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="metric skeleton" />
        ))}
      </div>
      <div className="panels">
        <div className="panel evolution skeleton" />
        <div className="panel devices skeleton" />
        <div className="panel stories skeleton" />
        <div className="panel traffic skeleton" />
      </div>
    </div>
  )
}
