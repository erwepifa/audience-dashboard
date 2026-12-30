import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, fetchCsv, type Filters } from './api'
import { daysBetween } from './dates'
import { errorText, type I18n } from './i18n'

export interface ToastMessage {
  text: string
  failed: boolean
}

/** Exemple : audience_2026-12-01_2026-12-30_Belgique_Mobile.csv */
export function csvFileName({ start, end, country, section, device }: Filters, { t }: I18n): string {
  const labels = [country && t.country[country], section && t.section[section], device && t.device[device]]
  return `${['audience', start, end, ...labels.filter(Boolean)].join('_')}.csv`
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function useExport(filters: Filters, i18n: I18n) {
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [exporting, setExporting] = useState(false)
  const running = useRef(false)

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), toast.failed ? 6000 : 2400)
    return () => clearTimeout(timer)
  }, [toast])

  const exportCsv = useCallback(async () => {
    if (running.current) return
    running.current = true
    setExporting(true)
    try {
      download(await fetchCsv(filters, i18n.lang), csvFileName(filters, i18n))
      setToast({ text: i18n.t.exportReady(daysBetween(filters.start, filters.end)), failed: false })
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'internal_error'
      setToast({ text: `${i18n.t.exportFailed} ${errorText(i18n.t, code)}`, failed: true })
    } finally {
      running.current = false
      setExporting(false)
    }
  }, [filters, i18n])

  return { toast, exporting, exportCsv }
}
