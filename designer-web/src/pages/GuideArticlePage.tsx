import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { ChevronRight, ListTree } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/common/components/ui/sheet'
import { ROUTES } from '@/constants/routes'
import { GuideArticlePager } from '@/features/settings/components/guide/GuideArticlePager'
import { GuideLanguageNotice } from '@/features/settings/components/guide/GuideLanguageNotice'
import { GuideMarkdown } from '@/features/settings/components/guide/GuideMarkdown'
import { GuideSidebarNav } from '@/features/settings/components/guide/GuideSidebarNav'
import { GuideTableOfContents } from '@/features/settings/components/guide/GuideTableOfContents'
import { SettingsSubpageLayout } from '@/features/settings/components/SettingsSubpageLayout'
import { findGuideArticle } from '@/features/settings/utils/guide.utils'

/** One article of the user guide, between the chapter list and its own table of contents. */
export default function GuideArticlePage() {
  const { t } = useTranslation()
  const { articleId } = useParams()
  const { hash } = useLocation()
  const topRef = useRef<HTMLDivElement>(null)
  const [navOpen, setNavOpen] = useState(false)
  const article = findGuideArticle(articleId)

  // A new article opens at its top, or at the section named in the link.
  useEffect(() => {
    const target = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null
    if (target) target.scrollIntoView({ block: 'start' })
    else topRef.current?.closest('main')?.scrollTo({ top: 0 })
  }, [articleId, hash])

  if (!article) return <Navigate to={ROUTES.helpCenter} replace />

  const ChapterIcon = article.chapter.icon

  return (
    <SettingsSubpageLayout
      title={t('settings.helpCenter.title')}
      actions={
        <Sheet open={navOpen} onOpenChange={setNavOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="sm" className="lg:hidden">
              <ListTree size={16} aria-hidden="true" /> {t('settings.helpCenter.allArticles')}
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-80 overflow-y-auto">
            <SheetHeader>
              <SheetTitle>{t('settings.helpCenter.title')}</SheetTitle>
              <SheetDescription className="sr-only">{t('settings.helpCenter.allArticles')}</SheetDescription>
            </SheetHeader>
            <div className="mt-4">
              <GuideSidebarNav activeSlug={article.slug} onNavigate={() => setNavOpen(false)} />
            </div>
          </SheetContent>
        </Sheet>
      }
    >
      <div
        ref={topRef}
        className="mx-auto grid w-full max-w-7xl gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start xl:grid-cols-[15rem_minmax(0,1fr)_13rem]"
      >
        <aside className="hidden lg:sticky lg:top-0 lg:block lg:max-h-[calc(100dvh-10rem)] lg:overflow-y-auto lg:pr-1">
          <GuideSidebarNav activeSlug={article.slug} />
        </aside>

        <Card className="min-w-0 p-5 sm:p-8 lg:p-10">
          <nav aria-label={t('settings.helpCenter.breadcrumb')} className="flex items-center gap-1 text-xs text-muted-foreground">
            <Link to={ROUTES.helpCenter} className="hover:text-foreground hover:underline">
              {t('settings.helpCenter.home')}
            </Link>
            <ChevronRight size={12} aria-hidden="true" />
            <span className="flex items-center gap-1">
              <ChapterIcon size={12} aria-hidden="true" /> {article.chapter.title}
            </span>
          </nav>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{article.title}</h1>
          <p className="mt-2 text-base text-muted-foreground">{article.description}</p>
          <GuideLanguageNotice className="mt-3" />
          <hr className="my-8 border-border" />
          <article lang="vi">
            <GuideMarkdown markdown={article.body} headings={article.headings} />
          </article>
          <GuideArticlePager slug={article.slug} />
        </Card>

        <aside className="hidden xl:sticky xl:top-0 xl:block xl:max-h-[calc(100dvh-10rem)] xl:overflow-y-auto">
          <GuideTableOfContents key={article.slug} headings={article.headings} />
        </aside>
      </div>
    </SettingsSubpageLayout>
  )
}
