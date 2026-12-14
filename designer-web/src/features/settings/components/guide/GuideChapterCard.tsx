import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card } from '@/common/components/ui/card'
import { paths } from '@/constants/routes'
import type { GuideChapter } from '../../content/guide/guide.manifest'

/** A chapter of the guide with links to its articles. */
export function GuideChapterCard({ chapter }: { chapter: GuideChapter }) {
  const { t } = useTranslation()
  const { icon: Icon, title, description, articles } = chapter

  return (
    <Card className="flex h-full min-w-0 flex-col p-5">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
        >
          <Icon size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-base font-semibold text-foreground">{title}</h3>
            <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">
              {t('settings.helpCenter.articleCount', { count: articles.length })}
            </span>
          </div>
          <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p>
        </div>
      </div>
      <ul className="mt-4 -mx-2 space-y-px">
        {articles.map((article) => (
          <li key={article.slug}>
            <Link
              to={paths.guideArticle(article.slug)}
              className="group flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-foreground/85 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="min-w-0 flex-1 truncate">{article.title}</span>
              <ChevronRight
                size={14}
                aria-hidden="true"
                className="shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
              />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
