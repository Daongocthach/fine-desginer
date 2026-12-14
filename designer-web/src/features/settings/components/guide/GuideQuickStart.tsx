import { useId } from 'react'
import { Link } from 'react-router-dom'
import { Cable, FolderPlus, PenTool, Rocket, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { paths } from '@/constants/routes'
import { findGuideArticle } from '../../utils/guide.utils'

const STEPS: { slug: string; icon: LucideIcon }[] = [
  { slug: 'projects', icon: FolderPlus },
  { slug: 'connections-overview', icon: Cable },
  { slug: 'widgets-basics', icon: PenTool },
  { slug: 'publish-runtime', icon: Rocket },
]

/** The four steps from an empty project to a running HMI. */
export function GuideQuickStart() {
  const { t } = useTranslation()
  const headingId = useId()

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="mb-3 text-base font-semibold text-foreground">
        {t('settings.helpCenter.quickStartTitle')}
      </h2>
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {STEPS.map(({ slug, icon: Icon }, index) => {
          const article = findGuideArticle(slug)
          if (!article) return null
          return (
            <li key={slug} className="min-w-0">
              <Link
                to={paths.guideArticle(slug)}
                className="group flex h-full items-start gap-3 rounded-card border border-border bg-card p-4 shadow-card transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon size={18} aria-hidden="true" />
                  <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-3xs font-semibold tabular-nums text-primary-foreground">
                    {index + 1}
                  </span>
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-foreground">{article.title}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{article.description}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
