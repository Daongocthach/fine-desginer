import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { SearchX, Send } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/common/components/feedback'
import { SearchField } from '@/common/components/SearchField'
import { Button } from '@/common/components/ui/button'
import { ROUTES } from '@/constants/routes'
import { DESIGNER_SHORTCUTS, HELP_CONTENT } from '@/features/settings/content/help.content'
import { HelpFaqList } from '@/features/settings/components/help/HelpFaqList'
import { HelpGuideCard } from '@/features/settings/components/help/HelpGuideCard'
import { KeyboardShortcutsCard } from '@/features/settings/components/help/KeyboardShortcutsCard'
import { SupportContactCard } from '@/features/settings/components/help/SupportContactCard'
import { SettingsSubpageLayout } from '@/features/settings/components/SettingsSubpageLayout'
import { pickLocalized } from '@/features/settings/utils/localized-content'
import { matchesSearch } from '@/features/settings/utils/search.utils'

const SECTION_TITLE_CLASS = 'mb-3 text-base font-semibold text-foreground'

/** Quick guides, FAQs and designer shortcuts, searchable in the current UI language. */
export default function HelpCenterPage() {
  const { t, i18n } = useTranslation()
  const [query, setQuery] = useState('')
  const guidesHeadingId = useId()
  const faqHeadingId = useId()
  const shortcutsHeadingId = useId()

  const content = pickLocalized(HELP_CONTENT, i18n.language)
  const searching = query.trim().length > 0
  const guides = content.guides.filter((guide) => matchesSearch(query, guide.title, guide.description, ...guide.steps))
  const faq = content.faq
    .map((category) => ({
      ...category,
      items: category.items.filter((item) => matchesSearch(query, category.title, item.question, item.answer)),
    }))
    .filter((category) => category.items.length > 0)
  const shortcuts = DESIGNER_SHORTCUTS.filter((shortcut) =>
    matchesSearch(
      query,
      t('settings.helpCenter.shortcutsTitle'),
      content.shortcuts[shortcut.id],
      ...shortcut.combos.flat().map((key) => (key === 'Mod' ? 'Ctrl Cmd' : key)),
    ),
  )
  const resultCount =
    guides.length + shortcuts.length + faq.reduce((total, category) => total + category.items.length, 0)

  return (
    <SettingsSubpageLayout title={t('settings.helpCenter.title')} subtitle={t('settings.helpCenter.subtitle')}>
      <div className="w-full max-w-5xl space-y-8">
        <div className="space-y-2">
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder={t('settings.helpCenter.searchPlaceholder')}
            className="max-w-xl"
          />
          <p role="status" className="min-h-4 px-1 text-xs text-muted-foreground">
            {searching ? t('settings.helpCenter.resultCount', { count: resultCount }) : ''}
          </p>
        </div>

        {searching && resultCount === 0 ? (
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
        ) : (
          <>
            {guides.length > 0 && (
              <section aria-labelledby={guidesHeadingId}>
                <h2 id={guidesHeadingId} className={SECTION_TITLE_CLASS}>
                  {t('settings.helpCenter.guidesTitle')}
                </h2>
                <div className="grid gap-4 md:grid-cols-2">
                  {guides.map((guide) => (
                    <HelpGuideCard key={guide.id} guide={guide} />
                  ))}
                </div>
              </section>
            )}

            {faq.length > 0 && (
              <section aria-labelledby={faqHeadingId}>
                <h2 id={faqHeadingId} className={SECTION_TITLE_CLASS}>
                  {t('settings.helpCenter.faqTitle')}
                </h2>
                <HelpFaqList categories={faq} expanded={searching} />
              </section>
            )}

            {shortcuts.length > 0 && (
              <section aria-labelledby={shortcutsHeadingId}>
                <h2 id={shortcutsHeadingId} className="text-base font-semibold text-foreground">
                  {t('settings.helpCenter.shortcutsTitle')}
                </h2>
                <p className="mb-3 mt-1 text-sm text-muted-foreground">
                  {t('settings.helpCenter.shortcutsDescription')}
                </p>
                <KeyboardShortcutsCard shortcuts={shortcuts} descriptions={content.shortcuts} />
              </section>
            )}
          </>
        )}

        <SupportContactCard />
      </div>
    </SettingsSubpageLayout>
  )
}
