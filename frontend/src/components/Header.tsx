import { CircleQuestionMark, Download } from 'lucide-react'
import type { Lang } from '../api'
import { useI18n } from '../i18n'
import { Icon, IconButton } from './Icon'

function BrandMark() {
  return (
    <svg className="brandmark" width="39" height="34" viewBox="0 0 42 36" aria-hidden="true">
      <path fill="#00796C" d="M1 14Q1 12 3 11L26 1Q29 0 29 3V14L4 25Q1 26 1 23Z" />
      <path fill="#004F4A" d="M14 20L29 13L29 16L14 23Z" />
      <path fill="#22AE8D" d="M14 23Q14 21 16 20L39 10Q41 9 41 12V23Q41 25 39 26L16 36Q14 37 14 34Z" />
    </svg>
  )
}

const LANGUAGES: { code: Lang; name: string }[] = [
  { code: 'fr', name: 'Français' },
  { code: 'en', name: 'English' },
]

interface HeaderProps {
  exporting: boolean
  onLang: (lang: Lang) => void
  onGuide: () => void
  onExport: () => void
}

export function Header({ exporting, onLang, onGuide, onExport }: HeaderProps) {
  const { lang, t } = useI18n()
  return (
    <header>
      <div className="wrap topbar">
        <div className="brand">
          <BrandMark />
          <strong>Audience</strong>
          <span className="fake">
            <i />
            {t.sample}
          </span>
        </div>
        <nav>
          <IconButton icon={CircleQuestionMark} label={t.guideLabel} className="help" onClick={onGuide} />
          <div className="language" role="group" aria-label={t.language}>
            {LANGUAGES.map(({ code, name }) => (
              <button
                key={code}
                type="button"
                className={code === lang ? 'now' : ''}
                aria-pressed={code === lang}
                onClick={() => onLang(code)}
              >
                {code.toUpperCase()}
                <span className="srOnly" lang={code}>
                  {name}
                </span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="export"
            aria-label={`${t.export} CSV`}
            aria-busy={exporting}
            title={t.exportTitle}
            onClick={onExport}
          >
            <Icon icon={Download} size={17} stroke={2} />
            <span>
              {t.export}
              <em> CSV</em>
            </span>
          </button>
        </nav>
      </div>
    </header>
  )
}
