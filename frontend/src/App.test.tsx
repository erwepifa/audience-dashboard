import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { audience, json } from './test/fixtures'

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()
const urls = () => fetchMock.mock.calls.map(([url]) => url)
const lastUrl = () => urls().at(-1) ?? ''
const card = (name: RegExp) => screen.findByRole('button', { name })

async function chooseCountry(name: string) {
  await userEvent.click(screen.getByRole('button', { name: /^(Pays|Country)/ }))
  await userEvent.click(screen.getByRole('menuitemradio', { name }))
}

beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockImplementation(async () => json(audience()))
  vi.stubGlobal('fetch', fetchMock)
})

describe('chargement', () => {
  it('demande la période par défaut et affiche les indicateurs', async () => {
    render(<App />)
    expect(screen.getByRole('status')).toHaveTextContent('Chargement')
    expect(await card(/^Visiteurs uniques/)).toHaveTextContent('3+50,0')
    expect(lastUrl()).toBe('/api/audience?start=2026-12-01&end=2026-12-30&granularity=day')
  })

  it('garde le dernier choix même si une réponse plus ancienne arrive après', async () => {
    render(<App />)
    await card(/^Visiteurs uniques/)
    const answers: Record<string, (response: Response) => void> = {}
    // Ce faux serveur ignore l'annulation : la vieille réponse arrive vraiment.
    fetchMock.mockImplementation(
      (url) => new Promise((resolve) => (answers[/country=(..)/.exec(url)?.[1] ?? ''] = resolve)),
    )
    await chooseCountry('Belgique')
    await chooseCountry('Suisse')

    await act(async () => answers.CH?.(json(audience(222))))
    expect(await card(/^Visiteurs uniques/)).toHaveTextContent('222')
    await act(async () => answers.BE?.(json(audience(111))))
    expect(await card(/^Visiteurs uniques/)).toHaveTextContent('222')
  })

  it('garde les anciens chiffres, signalés comme en attente, pendant un chargement', async () => {
    const { container } = render(<App />)
    await card(/^Visiteurs uniques/)
    fetchMock.mockImplementation(() => new Promise(() => undefined))
    await chooseCountry('Belgique')
    expect(container.querySelector('.results')).toHaveAttribute('aria-busy', 'true')
    expect(container.querySelector('.results')).toHaveClass('stale')
    expect(await card(/^Visiteurs uniques/)).toBeInTheDocument()
  })

  it('remplace les chiffres par une erreur, puis réussit au nouvel essai', async () => {
    render(<App />)
    await card(/^Visiteurs uniques/)
    fetchMock.mockImplementation(async () =>
      json({ error: { code: 'database_unavailable', message: '…', field: null } }, 503),
    )
    await chooseCountry('Belgique')
    expect(await screen.findByRole('alert')).toHaveTextContent('La base de données ne répond pas')
    expect(screen.queryByRole('button', { name: /^Visiteurs uniques/ })).not.toBeInTheDocument()

    fetchMock.mockImplementation(async () => json(audience(42)))
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await card(/^Visiteurs uniques/)).toHaveTextContent('42')
    expect(lastUrl()).toContain('country=BE')
  })

  it('signale une API injoignable', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Le serveur ne répond pas')
  })
})

describe('affichage', () => {
  it('change de langue sans perdre la sélection ni rappeler l’API', async () => {
    render(<App />)
    await card(/^Visiteurs uniques/)
    await chooseCountry('Belgique')
    await userEvent.click(await card(/^Taux de rebond/))
    const calls = fetchMock.mock.calls.length

    await userEvent.click(screen.getByRole('button', { name: /English/ }))
    expect(screen.getByRole('button', { name: /^Country/ })).toHaveTextContent('Belgium')
    expect(await card(/^Bounce rate/)).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement.lang).toBe('en')
    expect(fetchMock).toHaveBeenCalledTimes(calls)
  })

  it('écrit « — » pour une valeur indéfinie et reste utilisable sans aucune visite', async () => {
    const empty = audience(0)
    empty.summary.sessions.current = 0
    empty.summary.bounce_pct = { current: null, previous: null, change_pct: null }
    for (const device of empty.devices) Object.assign(device, { share_pct: null })
    fetchMock.mockImplementation(async () => json(empty))
    const { container } = render(<App />)
    const bounce = await card(/^Taux de rebond/)
    expect(bounce.querySelector('.kNumber')).toHaveTextContent('—')
    expect(bounce.querySelector('.delta')).toHaveClass('flat')
    expect(screen.getByText('Aucune visite pour cette sélection')).toBeInTheDocument()
    expect(container).not.toHaveTextContent('NaN')
  })

  it('montre une baisse du rebond en vert et une hausse en rouge', async () => {
    render(<App />)
    const bounce = await card(/^Taux de rebond/)
    expect(bounce.querySelector('.delta')).toHaveClass('up')

    const worse = audience()
    worse.summary.bounce_pct.change_pct = 12
    fetchMock.mockImplementation(async () => json(worse))
    await chooseCountry('Belgique')
    await waitFor(() => expect(document.querySelectorAll('.metric .delta')[3]).toHaveClass('down'))
  })
})

describe('calendrier', () => {
  const open = async () => {
    await card(/^Visiteurs uniques/)
    await userEvent.click(screen.getByRole('button', { name: /^Choisir une période/ }))
    return within(screen.getByRole('dialog'))
  }

  it('applique une plage libre, même choisie à l’envers', async () => {
    render(<App />)
    const calendar = await open()
    await userEvent.click(calendar.getByRole('button', { name: '20 déc. 2026' }))
    expect(calendar.getByRole('button', { name: 'Appliquer' })).toBeDisabled()
    await userEvent.click(calendar.getByRole('button', { name: '10 déc. 2026' }))
    expect(calendar.getByRole('status')).toHaveTextContent('11 jours')
    await userEvent.click(calendar.getByRole('button', { name: 'Appliquer' }))
    expect(lastUrl()).toContain('start=2026-12-10&end=2026-12-20')
    expect(screen.getByRole('button', { name: /^Choisir une période/ })).toHaveFocus()
  })

  it('accepte un seul jour, refuse le 31 décembre et plus de 90 jours', async () => {
    render(<App />)
    const calendar = await open()
    expect(calendar.getByRole('button', { name: '31 déc. 2026' })).toBeDisabled()
    const day = calendar.getByRole('button', { name: '30 déc. 2026' })
    await userEvent.click(day)
    const previous = calendar.getByRole('button', { name: 'Mois précédent' })
    await userEvent.click(previous)
    await userEvent.click(previous)
    expect(calendar.getByRole('button', { name: '1 oct. 2026' })).toBeDisabled()
    expect(calendar.getByRole('button', { name: '2 oct. 2026' })).toBeEnabled()
    await userEvent.click(calendar.getByRole('button', { name: 'Mois suivant' }))
    await userEvent.click(calendar.getByRole('button', { name: 'Mois suivant' }))
    await userEvent.click(calendar.getByRole('button', { name: '30 déc. 2026' }))
    await userEvent.click(calendar.getByRole('button', { name: 'Appliquer' }))
    expect(lastUrl()).toContain('start=2026-12-30&end=2026-12-30')
    expect(screen.getByText('Comparaison avec la veille')).toBeInTheDocument()
  })

  it('abandonne le brouillon avec Annuler ou Échap', async () => {
    render(<App />)
    const calendar = await open()
    const calls = fetchMock.mock.calls.length
    await userEvent.click(calendar.getByRole('button', { name: '7 jours' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Choisir une période/ })).toHaveFocus()
    expect(fetchMock).toHaveBeenCalledTimes(calls)
  })
})

describe('fiche article', () => {
  it('s’ouvre depuis le classement avec les mêmes filtres et rend le focus en se fermant', async () => {
    render(<App />)
    const title = /Dans les Alpes/
    const story = await screen.findByRole('button', { name: title })
    fetchMock.mockImplementation(async () =>
      json({
        article: audience().articles[0],
        views: { current: 4, previous: 0, change_pct: null },
        avg_read_seconds: { current: 56.25, previous: null, change_pct: null },
        daily: [],
      }),
    )
    await userEvent.click(story)
    const dialog = screen.getByRole('dialog', { name: title })
    expect(await within(dialog).findByText('4 pages vues')).toBeInTheDocument()
    expect(within(dialog).getByText('—')).toBeInTheDocument()
    expect(lastUrl()).toBe('/api/articles/A?start=2026-12-01&end=2026-12-30')

    await userEvent.click(within(dialog).getByRole('button', { name: 'Fermer' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(story).toHaveFocus()
  })
})

describe('export', () => {
  it('demande le CSV avec les filtres et la langue, sans granularité', async () => {
    let fileName = ''
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      fileName = this.download
    })
    URL.createObjectURL = vi.fn(() => 'blob:test')
    URL.revokeObjectURL = vi.fn()
    render(<App />)
    await card(/^Visiteurs uniques/)
    await chooseCountry('Belgique')
    fetchMock.mockImplementation(async () => new Response('csv'))
    await userEvent.click(screen.getByRole('button', { name: 'Exporter CSV' }))
    expect(await screen.findByText('CSV préparé · 30 jours')).toBeInTheDocument()
    expect(lastUrl()).toBe('/api/audience.csv?start=2026-12-01&end=2026-12-30&country=BE&lang=fr')
    expect(fileName).toBe('audience_2026-12-01_2026-12-30_Belgique.csv')
  })

  it('montre une erreur visible quand l’export échoue', async () => {
    render(<App />)
    await card(/^Visiteurs uniques/)
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await userEvent.click(screen.getByRole('button', { name: 'Exporter CSV' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Export impossible')
  })
})
