import { useCallback, useEffect, useState } from 'react'
import { ApiError } from './api'

interface Result<T> {
  key: string
  data: T | null
  error: ApiError | null
}

export interface RequestState<T> {
  /** Dernières données reçues. Pendant un chargement, ce sont encore les précédentes. */
  data: T | null
  error: ApiError | null
  loading: boolean
  retry: () => void
}

/**
 * Lance `load` à chaque nouvelle `key`. La dernière demande gagne toujours : l'appel précédent est
 * annulé, et sa réponse est ignorée si elle arrive quand même. `load` ne doit dépendre que de `key`.
 */
export function useRequest<T>(key: string, load: (signal: AbortSignal) => Promise<T>): RequestState<T> {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result<T>>({ key: '', data: null, error: null })
  const requestKey = `${key}#${attempt}`

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ key: requestKey, data, error: null })
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        // Les anciens chiffres sont retirés : ils ne répondent pas à la nouvelle demande.
        setResult({
          key: requestKey,
          data: null,
          error: error instanceof ApiError ? error : new ApiError('internal_error'),
        })
      },
    )
    return () => controller.abort()
    // `load` est recréée à chaque rendu ; `requestKey` décrit entièrement la demande.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  const loading = result.key !== requestKey
  return { data: result.data, error: loading ? null : result.error, loading, retry }
}
