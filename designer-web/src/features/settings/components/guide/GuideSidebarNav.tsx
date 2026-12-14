import { useId } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ROUTES, paths } from '@/constants/routes'
import { cn } from '@/utils/cn'
import { GUIDE_CHAPTERS } from '../../content/guide/guide.manifest'

interface GuideSidebarNavProps {
  activeSlug?: string
  /** Called after a link is followed, e.g. to close the mobile sheet. */
  onNavigate?: () => void
}

/** Every chapter and its articles, with the open article highlighted. */
export function GuideSidebarNav({ activeSlug, onNavigate }: GuideSidebarNavProps) {
  const { t } = useTranslation()
  const headingId = useId()

  return (
    <nav aria-labelledby={headingId} className="space-y-5">
      <h2 id={headingId} className="sr-only">
        {t('settings.helpCenter.allArticles')}
      </h2>
      <Link
        to={ROUTES.helpCenter}
        onClick={onNavigate}
        className="block rounded-md px-2 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t('settings.helpCenter.home')}
      </Link>
      {GUIDE_CHAPTERS.map(({ id, title, icon: Icon, articles }) => (
        <section key={id} aria-label={title}>
          <p className="mb-1 flex items-center gap-2 px-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Icon size={13} aria-hidden="true" />
            {title}
          </p>
          <ul className="space-y-px border-l border-border pl-2 ml-3.5">
            {articles.map((article) => {
              const active = article.slug === activeSlug
              return (
                <li key={article.slug}>
                  <Link
                    to={paths.guideArticle(article.slug)}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'relative block rounded-md px-2 py-1.5 text-sm leading-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? 'bg-primary/10 font-medium text-primary before:absolute before:-left-[9px] before:top-1 before:bottom-1 before:w-0.5 before:rounded-full before:bg-primary'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                    )}
                  >
                    {article.title}
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </nav>
  )
}
