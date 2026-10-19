import { useEffect, useMemo, useState, type MutableRefObject } from 'react'
import { ListPlus, Loader2, Plus, Save, Sparkles, Star, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import {
  useAddStarterGlossary,
  useProjectGlossary,
  usePutProjectGlossary,
  useTranslateGlossary,
} from '../../hooks/useProjectLocalization'
import type { ProjectGlossaryTerm, ProjectLanguage } from '../../types'
import { GLOSSARY_KEY_PATTERN, glossaryToken } from '../../utils/project-glossary.utils'

const NO_LANGUAGES: ProjectLanguage[] = []

/** Local row ids (React keys); never rendered. */
let lastRowId = 0
const newRowId = () => ++lastRowId

interface GlossaryRow {
  id: number
  key: string
  texts: Record<string, string>
}

interface GlossaryPanelProps {
  projectId: string
  languages: ProjectLanguage[]
  canEdit: boolean
  /** Set to false while terms are unsaved, so the owner can keep the panel open. */
  closeGuardRef?: MutableRefObject<boolean>
  /** Shows only the terms whose key or texts contain it. */
  search?: string
  languagesPending?: boolean
  onSetDefaultLanguage?: (language: ProjectLanguage) => void
  onRemoveLanguage?: (language: ProjectLanguage) => void
}

/** Shared terms of the project: `{t.key}` in a widget text shows the term in the language in use. */
export function GlossaryPanel({ projectId, languages = NO_LANGUAGES, ...editorProps }: GlossaryPanelProps) {
  const { t } = useTranslation()
  const query = useProjectGlossary(projectId)

  if (query.isLoading) {
    return (
      <div className="grid flex-1 place-items-center text-sm text-muted-foreground" role="status">
        <Loader2 size={18} className="animate-spin text-primary" aria-hidden="true" />
      </div>
    )
  }
  if (query.error) {
    return (
      <div className="grid flex-1 place-items-center p-6 text-center" role="alert">
        <div>
          <p className="text-sm font-medium text-destructive">
            {getErrorMessage(query.error, t('localization.glossary.loadError'))}
          </p>
          <Button className="mt-3.5" variant="outline" size="sm" onClick={() => void query.refetch()}>
            {t('localization.retry')}
          </Button>
        </div>
      </div>
    )
  }

  // Remounted after each save, so the rows always start from the stored terms.
  return (
    <GlossaryEditor
      key={query.dataUpdatedAt}
      projectId={projectId}
      languages={languages}
      terms={query.data ?? []}
      {...editorProps}
    />
  )
}

function toTerms(rows: readonly Pick<GlossaryRow, 'key' | 'texts'>[], languages: readonly ProjectLanguage[]) {
  return rows.map((row): ProjectGlossaryTerm => ({
    key: row.key.trim(),
    texts: Object.fromEntries(
      languages
        .map((language) => [language.locale, (row.texts[language.locale] ?? '').trim()] as const)
        .filter(([, text]) => text),
    ),
  }))
}

function GlossaryEditor({
  projectId,
  languages,
  terms,
  canEdit,
  closeGuardRef,
  search = '',
  languagesPending = false,
  onSetDefaultLanguage,
  onRemoveLanguage,
}: Omit<GlossaryPanelProps, 'languages'> & { languages: ProjectLanguage[]; terms: ProjectGlossaryTerm[] }) {
  const { t } = useTranslation()
  const putGlossary = usePutProjectGlossary(projectId)
  const translateGlossary = useTranslateGlossary(projectId)
  const addStarter = useAddStarterGlossary(projectId)
  const [rows, setRows] = useState<GlossaryRow[]>(() =>
    terms.map((term) => ({ id: newRowId(), key: term.key, texts: { ...term.texts } })),
  )
  const [selected, setSelected] = useState<ReadonlySet<number>>(() => new Set())
  const [translatingIds, setTranslatingIds] = useState<ReadonlySet<number>>(() => new Set())
  const [saveError, setSaveError] = useState<string | null>(null)

  const defaultLocale = languages.find((language) => language.isDefault)?.locale ?? languages[0]?.locale
  const targetLocales = languages.filter((language) => language.locale !== defaultLocale).map((l) => l.locale)
  const storedTerms = useMemo(() => toTerms(terms, languages), [languages, terms])
  const currentTerms = useMemo(() => toTerms(rows, languages), [languages, rows])
  const dirty = JSON.stringify(currentTerms) !== JSON.stringify(storedTerms)

  const keyCounts = new Map<string, number>()
  for (const row of rows) {
    const key = row.key.trim()
    if (key) keyCounts.set(key, (keyCounts.get(key) ?? 0) + 1)
  }
  const keyErrors = new Map(rows.map((row) => [row.id, keyError(row)] as const))
  function keyError(row: GlossaryRow) {
    const key = row.key.trim()
    if (!key) return t('localization.glossary.keyRequired')
    if (!GLOSSARY_KEY_PATTERN.test(key)) return t('localization.glossary.keyInvalid')
    if ((keyCounts.get(key) ?? 0) > 1) return t('localization.glossary.keyDuplicate')
    return undefined
  }
  const hasErrors = [...keyErrors.values()].some(Boolean)
  const needle = search.trim().toLocaleLowerCase()
  const visibleRows = needle
    ? rows.filter(
        (row) =>
          row.key.toLocaleLowerCase().includes(needle) ||
          Object.values(row.texts).some((text) => text.toLocaleLowerCase().includes(needle)),
      )
    : rows
  // Bulk actions only reach the selected rows the search shows.
  const visibleSelected: ReadonlySet<number> = new Set(
    visibleRows.filter((row) => selected.has(row.id)).map((row) => row.id),
  )
  const selectedCount = visibleSelected.size
  const allSelected = visibleRows.length > 0 && selectedCount === visibleRows.length

  useEffect(() => {
    if (closeGuardRef) closeGuardRef.current = !dirty
  }, [closeGuardRef, dirty])

  const updateRow = (id: number, patch: Partial<Omit<GlossaryRow, 'id'>>) => {
    setSaveError(null)
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  const updateText = (id: number, locale: string, value: string) => {
    setSaveError(null)
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, texts: { ...row.texts, [locale]: value } } : row)),
    )
  }

  const toggleRow = (id: number, checked: boolean) => {
    setSelected((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const deleteRows = (ids: ReadonlySet<number>) => {
    setSaveError(null)
    setRows((current) => current.filter((row) => !ids.has(row.id)))
    setSelected((current) => new Set([...current].filter((id) => !ids.has(id))))
  }

  /** AI fills the empty cells of `ids` from the default-language text (or the key); results stay unsaved. */
  const translateRows = async (ids: ReadonlySet<number>) => {
    const jobs = rows
      .filter((row) => ids.has(row.id) && !translatingIds.has(row.id))
      .map((row) => {
        const key = row.key.trim()
        const source = (defaultLocale ? row.texts[defaultLocale] : '')?.trim() || key
        const missing = targetLocales.filter((locale) => !(row.texts[locale] ?? '').trim())
        return { id: row.id, key, source, missing }
      })
      .filter((job) => GLOSSARY_KEY_PATTERN.test(job.key) && job.source && job.missing.length > 0)
    if (!jobs.length) {
      toast.info(t('localization.glossary.nothingToTranslate'))
      return
    }

    const jobIds = new Set(jobs.map((job) => job.id))
    setTranslatingIds((current) => new Set([...current, ...jobIds]))
    try {
      const result = await translateGlossary.mutateAsync({
        items: jobs.map((job) => ({ key: job.key, source: job.source })),
        targetLocales: [...new Set(jobs.flatMap((job) => job.missing))],
      })
      const textsById = new Map(jobs.map((job, index) => [job.id, result.items[index]?.texts ?? {}]))
      // Only cells that are still empty are filled, so edits made meanwhile are kept.
      setRows((current) =>
        current.map((row) => {
          const translated = textsById.get(row.id)
          if (!translated) return row
          const texts = { ...row.texts }
          for (const [locale, text] of Object.entries(translated))
            if (!(texts[locale] ?? '').trim()) texts[locale] = text
          return { ...row, texts }
        }),
      )
      toast.success(t('localization.glossary.translated', { count: result.translated }))
      if (result.failed > 0) toast.warning(t('localization.glossary.translatePartial', { count: result.failed }))
    } catch (error) {
      toast.error(getErrorMessage(error, t('localization.glossary.translateFailed')))
    } finally {
      setTranslatingIds((current) => new Set([...current].filter((id) => !jobIds.has(id))))
    }
  }

  const addStarterTerms = async () => {
    try {
      const result = await addStarter.mutateAsync()
      if (result.added > 0) toast.success(t('localization.glossary.starterAdded', { count: result.added }))
      else toast.info(t('localization.glossary.starterNone'))
    } catch (error) {
      toast.error(getErrorMessage(error, t('localization.glossary.addStarterFailed')))
    }
  }

  const save = async () => {
    if (hasErrors || !dirty || putGlossary.isPending) return
    setSaveError(null)
    try {
      await putGlossary.mutateAsync(currentTerms)
      toast.success(t('localization.glossary.saved'))
    } catch (error) {
      setSaveError(getErrorMessage(error, t('localization.glossary.saveFailed')))
    }
  }

  const translatingSelection = [...visibleSelected].some((id) => translatingIds.has(id))

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-4 sm:p-5">
      <div className="flex shrink-0 flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">{t('localization.glossary.hint')}</p>
        <div className="flex flex-wrap items-center gap-2.5">
          {dirty && <span className="text-xs text-muted-foreground">{t('localization.glossary.unsaved')}</span>}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 px-3.5 text-xs"
            disabled={!canEdit || dirty || addStarter.isPending}
            title={dirty ? t('localization.glossary.addStarterDirty') : undefined}
            onClick={() => void addStarterTerms()}
          >
            {addStarter.isPending ? (
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            ) : (
              <ListPlus size={14} aria-hidden="true" />
            )}
            <span>{t('localization.glossary.addStarter')}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 px-3.5 text-xs"
            disabled={!canEdit}
            onClick={() => setRows((current) => [...current, { id: newRowId(), key: '', texts: {} }])}
          >
            <Plus size={14} aria-hidden="true" />
            <span>{t('localization.glossary.addTerm')}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-9 gap-1.5 px-3.5 text-xs font-semibold"
            disabled={!canEdit || !dirty || hasErrors || putGlossary.isPending}
            onClick={() => void save()}
          >
            {putGlossary.isPending ? (
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            ) : (
              <Save size={14} aria-hidden="true" />
            )}
            <span>{putGlossary.isPending ? t('localization.glossary.saving') : t('localization.glossary.save')}</span>
          </Button>
        </div>
      </div>

      {selectedCount > 0 && (
        <div className="flex shrink-0 flex-wrap items-center gap-2.5 rounded-xl border border-border bg-muted/40 px-3 py-2">
          <span className="text-xs font-medium text-foreground">
            {t('localization.glossary.selectedCount', { count: selectedCount })}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 rounded-lg px-2.5 text-xs"
            disabled={!canEdit || targetLocales.length === 0 || translatingSelection}
            onClick={() => void translateRows(visibleSelected)}
          >
            {translatingSelection ? (
              <Loader2 size={13} className="animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles size={13} aria-hidden="true" />
            )}
            <span>
              {translatingSelection
                ? t('localization.glossary.translating')
                : t('localization.glossary.translateSelected')}
            </span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 rounded-lg px-2.5 text-xs text-destructive hover:text-destructive"
            disabled={!canEdit}
            onClick={() => deleteRows(visibleSelected)}
          >
            <Trash2 size={13} aria-hidden="true" />
            <span>{t('localization.glossary.deleteSelected')}</span>
          </Button>
        </div>
      )}

      {saveError && (
        <p role="alert" className="shrink-0 text-xs font-medium text-destructive">
          {saveError}
        </p>
      )}

      <div className="relative flex min-h-0 flex-1 overflow-auto rounded-xl border border-border bg-card shadow-xs">
        {rows.length === 0 || visibleRows.length === 0 ? (
          <p className="m-auto p-6 text-center text-sm text-muted-foreground">
            {rows.length === 0 ? t('localization.glossary.empty') : t('localization.noResults.title')}
          </p>
        ) : (
          <table className="w-full min-w-[720px] border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-muted text-left text-muted-foreground">
              <tr>
                <th className="w-10 px-3 py-2">
                  <Checkbox
                    aria-label={t('localization.glossary.selectAll')}
                    checked={allSelected ? true : selectedCount > 0 ? 'indeterminate' : false}
                    onCheckedChange={(checked) =>
                      setSelected(checked === true ? new Set(visibleRows.map((row) => row.id)) : new Set())
                    }
                  />
                </th>
                <th className="px-3 py-2 font-medium">{t('localization.glossary.keyLabel')}</th>
                {languages.map((language) => (
                  <th key={language.locale} className="px-3 py-2 font-medium">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="truncate font-semibold text-foreground">{language.displayName}</span>
                        {language.isDefault && (
                          <Badge
                            variant="active"
                            size="sm"
                            shape="pill"
                            className="h-4.5 px-1.5 text-[9px] font-semibold tracking-wider"
                          >
                            {t('localization.defaultBadge')}
                          </Badge>
                        )}
                      </div>
                      {!language.isDefault && canEdit && (onSetDefaultLanguage || onRemoveLanguage) && (
                        <div className="flex shrink-0 items-center gap-1">
                          {onSetDefaultLanguage && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              className="h-6 gap-1 rounded-lg px-1.5 text-[10px] text-muted-foreground hover:bg-primary/10 hover:text-primary"
                              disabled={languagesPending || dirty}
                              onClick={() => onSetDefaultLanguage(language)}
                              title={t('localization.setDefaultTitle', { name: language.displayName })}
                            >
                              <Star size={11} aria-hidden="true" />
                              <span>{t('localization.setDefault')}</span>
                            </Button>
                          )}
                          {onRemoveLanguage && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              className="h-6 w-6 rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              disabled={languagesPending}
                              onClick={() => onRemoveLanguage(language)}
                              title={t('localization.removeLanguageTitle', { name: language.displayName })}
                              aria-label={t('localization.removeLanguageTitle', { name: language.displayName })}
                            >
                              <Trash2 size={12} />
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </th>
                ))}
                <th className="w-20 px-3 py-2" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => {
                const label = row.key.trim() || '—'
                const translating = translatingIds.has(row.id)
                return (
                  <tr
                    key={row.id}
                    className={cn('border-t border-border align-top', selected.has(row.id) && 'bg-primary/5')}
                  >
                    <td className="px-3 py-3.5">
                      <Checkbox
                        aria-label={t('localization.glossary.selectRow', { key: label })}
                        checked={selected.has(row.id)}
                        onCheckedChange={(checked) => toggleRow(row.id, checked === true)}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        aria-label={t('localization.glossary.keyLabel')}
                        value={row.key}
                        placeholder={t('localization.glossary.keyPlaceholder')}
                        error={keyErrors.get(row.id)}
                        disabled={!canEdit}
                        onChange={(event) => updateRow(row.id, { key: event.target.value })}
                        className="text-xs"
                      />
                      {row.key.trim() && !keyErrors.get(row.id) && (
                        <code className="mt-1 block text-[11px] text-muted-foreground">
                          {glossaryToken(row.key.trim())}
                        </code>
                      )}
                    </td>
                    {languages.map((language) => (
                      <td key={language.locale} className="px-3 py-2">
                        <Input
                          aria-label={t('localization.glossary.textLabel', { language: language.displayName })}
                          value={row.texts[language.locale] ?? ''}
                          disabled={!canEdit}
                          onChange={(event) => updateText(row.id, language.locale, event.target.value)}
                          className="text-xs"
                        />
                      </td>
                    ))}
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          className="h-7 w-7 text-muted-foreground hover:text-primary"
                          disabled={!canEdit || targetLocales.length === 0 || translating}
                          aria-label={t('localization.glossary.translateRow', { key: label })}
                          title={t('localization.glossary.translateRow', { key: label })}
                          onClick={() => void translateRows(new Set([row.id]))}
                        >
                          {translating ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          disabled={!canEdit}
                          aria-label={t('localization.glossary.deleteAria', { key: label })}
                          title={t('localization.glossary.deleteAria', { key: label })}
                          onClick={() => deleteRows(new Set([row.id]))}
                        >
                          <Trash2 size={13} />
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
