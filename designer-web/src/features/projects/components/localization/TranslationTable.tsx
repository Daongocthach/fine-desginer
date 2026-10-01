import type { Ref } from 'react'
import { Loader2, Search, Star, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Textarea } from '@/common/components/ui/textarea'
import { cn } from '@/utils/cn'
import type { ProjectLanguage } from '../../types'
import {
  TRANSLATABLE_PROPERTY_LABELS,
  translatableProperty,
  translationCellKey,
  type TranslationGroup,
} from '../../utils/translation-table.utils'

interface TranslationTableProps {
  languages: readonly ProjectLanguage[]
  groups: readonly TranslationGroup[]
  /** True when no row matches the search at all. */
  noResults: boolean
  canEdit: boolean
  drafts: Readonly<Record<string, string>>
  savingKeys: ReadonlySet<string>
  languagesPending: boolean
  onDraftChange: (key: string, value: string) => void
  onCellBlur: (group: TranslationGroup, language: ProjectLanguage, value: string) => void
  onSetDefault: (language: ProjectLanguage) => void
  onRemove: (language: ProjectLanguage) => void
  /** Row observed to render or fetch more rows; shown while more are available. */
  loadMoreRef: Ref<HTMLTableRowElement>
  showLoadMore: boolean
  loadingMore: boolean
}

/** Widgets' translatable texts by language; non-default cells autosave on blur. */
export function TranslationTable({
  languages,
  groups,
  noResults,
  canEdit,
  drafts,
  savingKeys,
  languagesPending,
  onDraftChange,
  onCellBlur,
  onSetDefault,
  onRemove,
  loadMoreRef,
  showLoadMore,
  loadingMore,
}: TranslationTableProps) {
  const { t } = useTranslation()
  const propertyLabel = (property: string) => {
    const name = translatableProperty(property)
    return (TRANSLATABLE_PROPERTY_LABELS as readonly string[]).includes(name)
      ? t(`localization.properties.${name as (typeof TRANSLATABLE_PROPERTY_LABELS)[number]}`)
      : property
  }

  return (
    <table className="w-max min-w-full table-fixed border-separate border-spacing-0 text-sm">
      <colgroup>
        <col className="w-[240px]" />
        {languages.map((language) => (
          <col key={language.locale} className="w-[300px]" />
        ))}
      </colgroup>

      <thead>
        <tr className="hover:bg-transparent">
          <th className="sticky left-0 top-0 z-30 h-10 w-[240px] min-w-[240px] max-w-[240px] border-b border-r border-slate-200 bg-slate-100/95 px-3.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-600 select-none dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-300">
            {t('localization.objectColumn')}
          </th>
          {languages.map((language) => (
            <th
              key={language.locale}
              className="sticky top-0 z-20 h-10 w-[300px] min-w-[300px] max-w-[300px] border-b border-r border-slate-200 bg-slate-100/95 px-3 text-left select-none dark:border-slate-800 dark:bg-slate-900/95"
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 truncate">
                  <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {language.displayName}
                  </span>
                  {language.isDefault && (
                    <Badge variant="active" size="sm" className="h-4.5 px-1.5 text-[9px] font-semibold tracking-wider">
                      {t('localization.defaultBadge')}
                    </Badge>
                  )}
                </div>

                {!language.isDefault && canEdit && (
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      className="h-6 gap-1 px-1.5 text-[10px] text-muted-foreground hover:bg-primary/10 hover:text-primary"
                      disabled={languagesPending || savingKeys.size > 0}
                      onClick={() => onSetDefault(language)}
                      title={t('localization.setDefaultTitle', { name: language.displayName })}
                    >
                      <Star size={11} aria-hidden="true" />
                      <span>{t('localization.setDefault')}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      className="h-6 w-6 rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      disabled={languagesPending}
                      onClick={() => onRemove(language)}
                      title={t('localization.removeLanguageTitle', { name: language.displayName })}
                      aria-label={t('localization.removeLanguageTitle', { name: language.displayName })}
                    >
                      <Trash2 size={12} />
                    </Button>
                  </div>
                )}
              </div>
            </th>
          ))}
        </tr>
      </thead>

      <tbody>
        {groups.map((group) => (
          <tr key={group.key} className="group transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-900/40">
            <td className="sticky left-0 z-10 w-[240px] min-w-[240px] max-w-[240px] align-top border-b border-r border-slate-200 bg-white/95 px-3 py-1.5 group-hover:bg-slate-50/95 dark:border-slate-800 dark:bg-[#090f1d]/95 dark:group-hover:bg-slate-900/95">
              <p
                className="break-words text-xs font-semibold text-slate-900 dark:text-slate-100"
                title={group.widget.name}
              >
                {group.widget.name}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-muted-foreground">
                <span className="truncate max-w-[130px]" title={group.screen.name}>
                  {group.screen.name}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex shrink-0 items-center rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {propertyLabel(group.property)}
                </span>
              </div>
            </td>

            {languages.map((language) => {
              const key = translationCellKey(group.widgetId, group.property, language.locale)
              const value =
                drafts[key] ?? group.rows.get(language.locale)?.value ?? (language.isDefault ? group.sourceValue : '')
              const saving = savingKeys.has(key)
              return (
                <td
                  key={language.locale}
                  className="w-[300px] min-w-[300px] max-w-[300px] align-top border-b border-r border-slate-100 px-2 py-1.5 dark:border-slate-800/70"
                >
                  {language.isDefault ? (
                    <div
                      className="min-h-[36px] w-full select-text whitespace-pre-wrap break-words rounded-md border border-slate-200/90 bg-slate-50/90 px-2.5 py-1.5 text-xs leading-snug text-slate-800 shadow-2xs dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200"
                      title={value || group.sourceValue}
                    >
                      {value || group.sourceValue || (
                        <span className="italic text-muted-foreground/50">{t('localization.empty')}</span>
                      )}
                    </div>
                  ) : (
                    <div className="relative w-full">
                      <Textarea
                        value={value}
                        disabled={!canEdit}
                        aria-label={t('localization.cellAria', {
                          widget: group.widget.name,
                          property: propertyLabel(group.property),
                          language: language.displayName,
                        })}
                        placeholder={t('localization.translationPlaceholder')}
                        rows={1}
                        className={cn(
                          'min-h-[36px] resize-y rounded-lg px-2.5 py-1.5 text-xs leading-snug placeholder:text-muted-foreground/45',
                          saving && 'pr-7',
                        )}
                        onChange={(event) => onDraftChange(key, event.target.value)}
                        onBlur={(event) => onCellBlur(group, language, event.target.value)}
                        onKeyDown={(event) => {
                          if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') event.currentTarget.blur()
                        }}
                      />
                      {saving && (
                        <span className="pointer-events-none absolute right-2 top-2" role="status">
                          <Loader2 size={12} className="animate-spin text-primary" aria-label={t('common.saving')} />
                        </span>
                      )}
                    </div>
                  )}
                </td>
              )
            })}
          </tr>
        ))}

        {noResults && (
          <tr className="hover:bg-transparent">
            <td
              colSpan={languages.length + 1}
              className="h-64 border-b border-slate-200 p-6 align-top dark:border-slate-800"
            >
              <div className="flex flex-col items-center pt-14 text-center text-muted-foreground">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted/60">
                  <Search size={22} className="text-muted-foreground/70" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold text-foreground">{t('localization.noResults.title')}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t('localization.noResults.description')}</p>
              </div>
            </td>
          </tr>
        )}

        {showLoadMore && (
          <tr ref={loadMoreRef} className="h-12 hover:bg-transparent">
            <td
              colSpan={languages.length + 1}
              className="border-b border-slate-200 py-3 text-center text-xs text-muted-foreground bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/30"
            >
              {loadingMore ? (
                <span className="inline-flex items-center gap-2 font-medium" role="status">
                  <Loader2 size={14} className="animate-spin text-primary" aria-hidden="true" />{' '}
                  {t('localization.loadingMore')}
                </span>
              ) : (
                t('localization.scrollToLoad')
              )}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  )
}
