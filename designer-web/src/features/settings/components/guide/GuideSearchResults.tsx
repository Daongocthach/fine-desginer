import { Link } from 'react-router-dom'
import { SearchX, Send } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/common/components/feedback'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { ROUTES, paths } from '@/constants/routes'
import type { GuideSearchResult } from '../../utils/guide.utils'

/** Articles matching the search, with the passage that matched. */
export function GuideSearchResults({ results }: { results: GuideSearchResult[] }) {
  const { t } = useTranslation()

  if (results.length === 0) {
    return (
      <EmptyState
        icon={SearchX}
        title={t('settings.helpCenter.noResultsTitle')}
        description={t('settings.helpCenter.noResultsDescription')}
        className="min-h-[260px] flex-none p-10"
        action={
          <Button asChild className="mt-5">
            <Link to={ROUTES.feedback}>
              <Send size={16} aria-hidden="true" /> {t('settings.feedback.title')}
            </Link>
          </Button>
        }
      />
    )
  }

  return (
    <Card className="overflow-hidden p-0">
      <ul>
        {results.map(({ article, snippet }) => {
          const Icon = article.chapter.icon
          return (
            <li key={article.slug} className="border-b border-border last:border-b-0">
              <Link
                to={paths.guideArticle(article.slug)}
                className="flex gap-3 px-5 py-4 transition-colors hover:bg-accent/60 focus-visible:bg-accent focus-visible:outline-none"
              >
                <Icon size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
                <span className="min-w-0">
                  <span className="block text-2xs font-medium uppercase tracking-wider text-muted-foreground">
                    {article.chapter.title}
                  </span>
                  <span className="mt-0.5 block text-sm font-semibold text-foreground">{article.title}</span>
                  <span className="mt-1 line-clamp-2 block text-xs leading-5 text-muted-foreground">{snippet}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
