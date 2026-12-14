import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { paths } from '@/constants/routes'
import { cn } from '@/utils/cn'
import { adjacentGuideArticles, type GuideArticle } from '../../utils/guide.utils'

function PagerLink({ article, direction }: { article: GuideArticle; direction: 'previous' | 'next' }) {
  const { t } = useTranslation()
  const next = direction === 'next'
  return (
    <Link
      to={paths.guideArticle(article.slug)}
      className={cn(
        'group flex min-w-0 flex-1 flex-col gap-1 rounded-lg border border-border p-4 transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        next && 'items-end text-right',
      )}
    >
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {!next && <ArrowLeft size={14} aria-hidden="true" className="transition-transform group-hover:-translate-x-0.5" />}
        {t(`settings.helpCenter.${direction}`)}
        {next && <ArrowRight size={14} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />}
      </span>
      <span className="text-sm font-medium text-foreground group-hover:text-primary">{article.title}</span>
    </Link>
  )
}

/** Links to the previous and next article in reading order. */
export function GuideArticlePager({ slug }: { slug: string }) {
  const { previous, next } = adjacentGuideArticles(slug)
  return (
    <div className="mt-12 flex flex-col gap-3 border-t border-border pt-6 sm:flex-row">
      {previous ? <PagerLink article={previous} direction="previous" /> : <span className="hidden flex-1 sm:block" />}
      {next ? <PagerLink article={next} direction="next" /> : <span className="hidden flex-1 sm:block" />}
    </div>
  )
}
