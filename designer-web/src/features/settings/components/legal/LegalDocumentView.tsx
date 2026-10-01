import { useId } from 'react'
import { Link } from 'react-router-dom'
import { Send } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { ROUTES } from '@/constants/routes'
import type { LegalDocumentContent, LegalDocumentKey } from '../../types/support-content.types'

interface LegalDocumentViewProps {
  documentKey: LegalDocumentKey
  content: LegalDocumentContent
  lastUpdated: Date
}

/** A long document with a table of contents that stays visible on wide screens. */
export function LegalDocumentView({ documentKey, content, lastUpdated }: LegalDocumentViewProps) {
  const { t, i18n } = useTranslation()
  const contentsHeadingId = useId()
  const anchor = (sectionId: string) => `${documentKey}-${sectionId}`
  const formattedDate = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' }).format(lastUpdated)

  return (
    <div className="grid w-full max-w-5xl gap-5 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
      <nav aria-labelledby={contentsHeadingId} className="lg:sticky lg:top-4">
        <Card className="p-4">
          <h2
            id={contentsHeadingId}
            className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
          >
            {t('settings.legal.contents')}
          </h2>
          <ol className="space-y-0.5 text-sm">
            {content.sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${anchor(section.id)}`}
                  className="block rounded-lg px-2 py-1.5 leading-5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </Card>
      </nav>

      <Card className="min-w-0 p-5 sm:p-8">
        <article>
          <p className="text-xs font-medium text-muted-foreground">
            {t('settings.legal.lastUpdated', { date: formattedDate })}
          </p>
          <p className="mt-3 text-sm leading-7 text-foreground">{content.intro}</p>

          {content.sections.map((section) => (
            <section
              key={section.id}
              id={anchor(section.id)}
              aria-labelledby={`${anchor(section.id)}-title`}
              className="mt-8 scroll-mt-6"
            >
              <h2 id={`${anchor(section.id)}-title`} className="text-base font-semibold text-foreground">
                {section.title}
              </h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph} className="mt-2 text-sm leading-7 text-muted-foreground">
                  {paragraph}
                </p>
              ))}
              {section.items && (
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-7 text-muted-foreground">
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          <footer className="mt-10 flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">{t('settings.legal.questions')}</p>
            <Button asChild variant="outline" size="sm">
              <Link to={ROUTES.feedback}>
                <Send size={14} aria-hidden="true" /> {t('settings.feedback.title')}
              </Link>
            </Button>
          </footer>
        </article>
      </Card>
    </div>
  )
}
