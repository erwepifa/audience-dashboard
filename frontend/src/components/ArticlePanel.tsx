import { ArrowDown, ArrowRight, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react'
import type { Dispatch } from 'react'
import type { Article } from '../api'
import { useI18n } from '../i18n'
import { PAGE_SIZE, type Action, type SortKey, type State } from '../state'
import { Cover } from './Cover'
import { Icon, IconButton } from './Icon'
import { Variation } from './Variation'

const COLUMNS: SortKey[] = ['views', 'read', 'change']

interface ArticlePanelProps {
  /** Déjà triés. */
  articles: Article[]
  state: State
  dispatch: Dispatch<Action>
  onOpen: (id: string) => void
  onViewAll: () => void
}

export function ArticlePanel({ articles, state, dispatch, onOpen, onViewAll }: ArticlePanelProps) {
  const { lang, t, f } = useI18n()
  const { sort, ascending, page } = state
  const first = page * PAGE_SIZE
  const visible = articles.slice(first, first + PAGE_SIZE)
  const pages = Math.ceil(articles.length / PAGE_SIZE)

  const header = (key: SortKey) => {
    const active = key === sort
    const direction = ascending ? 'ascending' : 'descending'
    const icon = active ? (ascending ? ArrowUp : ArrowDown) : ArrowUpDown
    return (
      <th key={key} className={key} aria-sort={active ? direction : undefined}>
        <button
          type="button"
          className={active ? 'sortOn' : ''}
          onClick={() => dispatch({ type: 'sort', sort: key })}
        >
          {t.headings[key]}
          <Icon icon={icon} size={13} stroke={2} />
        </button>
      </th>
    )
  }

  return (
    <section className="panel stories">
      <div className="panelHead">
        <h2>{t.articles}</h2>
        <button type="button" className="textLink" onClick={onViewAll}>
          {t.viewAll}
          <Icon icon={ArrowRight} size={15} stroke={2} />
        </button>
      </div>
      <div id="list">
        <table className="ranking">
          <thead>
            <tr>
              <th>Article</th>
              {COLUMNS.map(header)}
            </tr>
          </thead>
          <tbody>
            {visible.map((article, i) => (
              // Toute la ligne est cliquable ; au clavier, on passe par le bouton du titre.
              <tr
                key={article.id}
                data-act="article"
                onClick={(event) => {
                  event.currentTarget.querySelector('button')?.focus({ preventScroll: true })
                  onOpen(article.id)
                }}
              >
                <td>
                  <button type="button" className="story">
                    <span className="rank">{first + i + 1}</span>
                    <Cover id={article.id} />
                    <span className="headline" title={article.title[lang]}>
                      {article.title[lang]}
                    </span>
                  </button>
                </td>
                <td className="views">{f.number(article.views.current)}</td>
                <td className="read">{f.duration(article.avg_read_seconds.current)}</td>
                <td className="change">
                  <Variation value={article.views.change_pct} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {pages > 1 && (
          <div className="pager">
            <span aria-live="polite">{t.pageRange(first + 1, first + visible.length, articles.length)}</span>
            <div>
              <IconButton
                icon={ChevronLeft}
                label={t.previousPage}
                disabled={page === 0}
                onClick={() => dispatch({ type: 'page', page: page - 1 })}
              />
              <IconButton
                icon={ChevronRight}
                label={t.nextPage}
                disabled={page === pages - 1}
                onClick={() => dispatch({ type: 'page', page: page + 1 })}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
