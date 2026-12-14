import { useId, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BookOpenText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { SearchField } from '@/common/components/SearchField'
import { paths } from '@/constants/routes'
import { GUIDE_CHAPTERS } from '@/features/settings/content/guide/guide.manifest'
import { GuideChapterCard } from '@/features/settings/components/guide/GuideChapterCard'
import { GuideLanguageNotice } from '@/features/settings/components/guide/GuideLanguageNotice'
import { GuideQuickStart } from '@/features/settings/components/guide/GuideQuickStart'
import { GuideSearchResults } from '@/features/settings/components/guide/GuideSearchResults'
import { SupportContactCard } from '@/features/settings/components/guide/SupportContactCard'
import { SettingsSubpageLayout } from '@/features/settings/components/SettingsSubpageLayout'
import { findGuideArticle, searchGuide } from '@/features/settings/utils/guide.utils'

/** Articles people look for most, offered under the search box. */
const POPULAR = ['ai-agent-chat', 'mcp-connect', 'project-members', 'opc-ua', 'data-binding', 'model-3d']

/** The user guide: search, quick start and every chapter. */
export default function HelpCenterPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const chaptersHeadingId = useId()

  const searching = query.trim().length > 0
  const results = useMemo(() => searchGuide(query), [query])

  const setQuery = (value: string) =>
    setParams(value ? { q: value } : {}, { replace: true, preventScrollReset: true })

  return (
    <SettingsSubpageLayout title={t('settings.helpCenter.title')} subtitle={t('settings.helpCenter.subtitle')}>
      <div className="mx-auto w-full max-w-6xl space-y-8">
        <section className="relative overflow-hidden rounded-card border border-border bg-gradient-to-br from-primary/10 via-card to-card p-6 shadow-card sm:p-8">
          <BookOpenText
            aria-hidden="true"
            className="pointer-events-none absolute -right-6 -top-6 h-40 w-40 text-primary/10"
          />
          <h2 className="relative text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {t('settings.helpCenter.heroTitle')}
          </h2>
          <p className="relative mt-1 max-w-2xl text-sm text-muted-foreground">
            {t('settings.helpCenter.heroDescription')}
          </p>
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder={t('settings.helpCenter.searchPlaceholder')}
            hideLabel
            className="relative mt-5 max-w-2xl"
            inputClassName="h-11 bg-background text-base sm:text-sm"
          />
          <div className="relative mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">{t('settings.helpCenter.popular')}</span>
            {POPULAR.map((slug) => {
              const article = findGuideArticle(slug)
              if (!article) return null
              return (
                <Link
                  key={slug}
                  to={paths.guideArticle(slug)}
                  className="rounded-full border border-border bg-background/80 px-3 py-1 text-xs text-foreground transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {article.title}
                </Link>
              )
            })}
          </div>
          <GuideLanguageNotice className="relative mt-4" />
        </section>

        {searching ? (
          <section aria-live="polite" className="space-y-3">
            <p className="px-1 text-xs text-muted-foreground">
              {t('settings.helpCenter.resultCount', { count: results.length })}
            </p>
            <GuideSearchResults results={results} />
          </section>
        ) : (
          <>
            <GuideQuickStart />
            <section aria-labelledby={chaptersHeadingId}>
              <h2 id={chaptersHeadingId} className="mb-3 text-base font-semibold text-foreground">
                {t('settings.helpCenter.chaptersTitle')}
              </h2>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {GUIDE_CHAPTERS.map((chapter) => (
                  <GuideChapterCard key={chapter.id} chapter={chapter} />
                ))}
              </div>
            </section>
          </>
        )}

        <SupportContactCard />
      </div>
    </SettingsSubpageLayout>
  )
}
