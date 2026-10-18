import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { ArrowUpDown, Loader2, Search, Sparkles, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { useProjectLanguageActions } from '../../hooks/useProjectLanguageActions'
import { useInfiniteProjectTranslations, useProjectLanguages } from '../../hooks/useProjectLocalization'
import { useTranslationDrafts } from '../../hooks/useTranslationDrafts'
import type { ProjectLanguage } from '../../types'
import {
  compareTranslationGroups,
  filterTranslationGroups,
  toTranslationGroup,
  TRANSLATION_SORTS,
  type TranslationSort,
} from '../../utils/translation-table.utils'
import { AddLanguageMenu } from './AddLanguageMenu'
import { GlossaryPanel } from './GlossaryPanel'
import { TranslationTable } from './TranslationTable'

/** Rows rendered per step while scrolling; pages are fetched as the rendered rows run out. */
const ROWS_STEP = 40
const PAGE_SIZE = 50
const NO_LANGUAGES: ProjectLanguage[] = []

interface ProjectLocalizationPanelProps {
  projectId: string
  canEdit: boolean
  onClose?: () => void
  /** Set to false while translations are unsaved, so the owner can keep the panel open. */
  closeGuardRef?: MutableRefObject<boolean>
}

/** Translation table of a project: languages, per-cell autosave and AI translation. */
export function ProjectLocalizationPanel({
  projectId,
  canEdit,
  onClose,
  closeGuardRef,
}: ProjectLocalizationPanelProps) {
  const { t } = useTranslation()
  const languagesQuery = useProjectLanguages(projectId)
  const translationsQuery = useInfiniteProjectTranslations(projectId, PAGE_SIZE)
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = translationsQuery
  const languages = languagesQuery.data ?? NO_LANGUAGES
  const { drafts, savingKeys, setDraft, saveCell } = useTranslationDrafts(projectId, canEdit, closeGuardRef)
  const actions = useProjectLanguageActions(projectId, languages, canEdit)

  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<TranslationSort>('position')
  const [view, setView] = useState<'table' | 'glossary'>('table')
  const [visibleCount, setVisibleCount] = useState(ROWS_STEP)
  const loadMoreRef = useRef<HTMLTableRowElement>(null)

  const existingLocales = useMemo(
    () => new Set(languages.map((language) => language.locale.toLowerCase())),
    [languages],
  )
  const groups = useMemo(
    () => (translationsQuery.data?.pages.flatMap((page) => page.items) ?? []).map(toTranslationGroup),
    [translationsQuery.data],
  )
  const visibleGroups = useMemo(
    () =>
      filterTranslationGroups(groups, search).sort((left, right) =>
        compareTranslationGroups(left, right, sort, languages),
      ),
    [groups, languages, search, sort],
  )
  const renderedGroups = visibleGroups.slice(0, visibleCount)
  const hasMoreRows = visibleCount < visibleGroups.length
  const canAutoLoadPage = !search.trim() && Boolean(hasNextPage)

  useEffect(() => {
    const marker = loadMoreRef.current
    if (!marker || (!hasMoreRows && !canAutoLoadPage)) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        if (hasMoreRows) setVisibleCount((current) => Math.min(current + ROWS_STEP, visibleGroups.length))
        if (canAutoLoadPage && !isFetchingNextPage) void fetchNextPage()
      },
      { rootMargin: '240px' },
    )
    observer.observe(marker)
    return () => observer.disconnect()
  }, [canAutoLoadPage, fetchNextPage, hasMoreRows, isFetchingNextPage, visibleGroups.length])

  if (languagesQuery.isLoading || translationsQuery.isLoading) {
    return (
      <div className="grid h-full place-items-center bg-background text-sm text-muted-foreground" role="status">
        <div className="flex items-center gap-2.5">
          <Loader2 size={18} className="animate-spin text-primary" aria-hidden="true" />
          <span>{t('localization.loading')}</span>
        </div>
      </div>
    )
  }

  const requestError = languagesQuery.error ?? translationsQuery.error
  if (requestError) {
    return (
      <div className="grid h-full place-items-center bg-background p-6 text-center" role="alert">
        <div>
          <p className="text-sm font-medium text-destructive">
            {getErrorMessage(requestError, t('localization.loadError'))}
          </p>
          <Button
            className="mt-3.5"
            variant="outline"
            size="sm"
            onClick={() => void Promise.all([languagesQuery.refetch(), translationsQuery.refetch()])}
          >
            {t('localization.retry')}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col bg-background text-foreground">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-6">
        <div className="flex min-w-0 items-center gap-5">
          <h2 className="text-base font-semibold tracking-tight text-foreground">{t('localization.title')}</h2>
          <div className="flex items-center gap-1 rounded-xl bg-muted p-1" role="group">
            {(['table', 'glossary'] as const).map((tab) => (
              <Button
                key={tab}
                type="button"
                variant="ghost"
                size="sm"
                aria-pressed={view === tab}
                className={cn(
                  'h-7 rounded-lg px-3 text-xs',
                  view === tab ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                )}
                onClick={() => setView(tab)}
              >
                {t(`localization.tabs.${tab}`)}
              </Button>
            ))}
          </div>
        </div>

        {onClose && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="h-8 w-8 rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            onClick={onClose}
            aria-label={t('localization.close')}
            title={t('localization.closeHint')}
          >
            <X size={16} />
          </Button>
        )}
      </header>

      {view === 'glossary' ? (
        <GlossaryPanel projectId={projectId} languages={languages} canEdit={canEdit} closeGuardRef={closeGuardRef} />
      ) : (
        <>
          <div className="shrink-0 border-b border-border bg-muted/20 px-6 py-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="relative min-w-[280px] flex-1 max-w-md">
                <Input
                  label={t('localization.searchLabel')}
                  startIcon={<Search size={15} />}
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value)
                    setVisibleCount(ROWS_STEP)
                  }}
                  placeholder={t('localization.searchPlaceholder')}
                  className={cn('text-xs', search && 'pr-8')}
                />
                {search && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => {
                      setSearch('')
                      setVisibleCount(ROWS_STEP)
                    }}
                    aria-label={t('common.clearSearch')}
                    title={t('common.clearSearch')}
                    className="absolute bottom-1 right-1 h-7 w-7 text-muted-foreground hover:text-foreground"
                  >
                    <X size={13} />
                  </Button>
                )}
              </div>

              <div className="flex items-end gap-2.5">
                <Select
                  value={sort}
                  onValueChange={(value) => {
                    setSort(value as TranslationSort)
                    setVisibleCount(ROWS_STEP)
                  }}
                >
                  <SelectTrigger label={t('localization.sortLabel')} containerClassName="w-48" className="text-xs">
                    <ArrowUpDown size={13} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                    <SelectValue className="flex-1" />
                  </SelectTrigger>
                  <SelectContent align="end" className="text-xs">
                    {TRANSLATION_SORTS.map((option) => (
                      <SelectItem key={option} value={option}>
                        {t(`localization.sort.${option}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <AddLanguageMenu
                  existingLocales={existingLocales}
                  disabled={!canEdit || actions.languagesPending}
                  pending={actions.languagesPending}
                  onAdd={actions.addLanguage}
                />

                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  className="h-9 gap-1.5 px-3.5 text-xs font-semibold shadow-xs active:scale-[0.98]"
                  disabled={!canEdit || actions.translating || savingKeys.size > 0}
                  onClick={() => void actions.translateAutomatically()}
                >
                  {actions.translating ? (
                    <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles size={14} aria-hidden="true" />
                  )}
                  <span>{actions.translating ? t('localization.aiTranslating') : t('localization.aiTranslate')}</span>
                </Button>
              </div>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4 sm:p-5">
            <div className="relative flex min-h-0 flex-1 overflow-auto rounded-xl border border-border bg-card shadow-xs">
              <TranslationTable
                languages={languages}
                groups={renderedGroups}
                noResults={visibleGroups.length === 0}
                canEdit={canEdit}
                drafts={drafts}
                savingKeys={savingKeys}
                languagesPending={actions.languagesPending}
                onDraftChange={setDraft}
                onCellBlur={(group, language, value) => void saveCell(group, language, value)}
                onSetDefault={(language) => void actions.setDefaultLanguage(language.locale, language.displayName)}
                onRemove={(language) => void actions.removeLanguage(language.locale, language.displayName)}
                loadMoreRef={loadMoreRef}
                showLoadMore={hasMoreRows || canAutoLoadPage}
                loadingMore={isFetchingNextPage}
              />
            </div>
          </div>
        </>
      )}
    </div>
  )
}
