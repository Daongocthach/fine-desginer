import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { ArrowUpDown, Languages, Loader2, Search, Sparkles, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { getErrorMessage } from '@/services/api'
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
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card/90 px-6 backdrop-blur">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-primary/20 bg-primary/10 text-primary shadow-xs">
            <Languages size={18} aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-foreground">{t('localization.title')}</h2>
              <Badge variant="secondary" size="sm" className="h-5 px-1.5 text-[11px] font-medium">
                {t('localization.languageCount', { count: languages.length })}
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {t('localization.summary', { visible: visibleGroups.length, total: groups.length })}
            </p>
          </div>
        </div>

        {onClose && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="h-8 w-8 rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            onClick={onClose}
            aria-label={t('localization.close')}
            title={t('localization.closeHint')}
          >
            <X size={18} />
          </Button>
        )}
      </header>

      <div className="shrink-0 border-b border-border/80 bg-muted/30 px-6 py-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Input
            label={t('localization.searchLabel')}
            startIcon={<Search size={15} />}
            containerClassName="min-w-[280px] flex-1 max-w-md"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setVisibleCount(ROWS_STEP)
            }}
            placeholder={t('localization.searchPlaceholder')}
            className="text-xs"
          />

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
              className="h-9 gap-1.5 px-3.5 text-xs font-medium shadow-xs active:scale-[0.98]"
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

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4">
        <div className="relative flex min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#090f1d]">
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
    </div>
  )
}
