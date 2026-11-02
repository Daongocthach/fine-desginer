import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type MutableRefObject,
  type ReactNode,
} from 'react'
import { Languages, Search, Sparkles, Trash2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { GlossaryTable } from './GlossaryTable'
import { isBlank, type GlossaryRow, type DropTarget } from './glossary-grid.utils'
import { useProjectGlossary, useTranslateGlossary } from '../../hooks/useProjectLocalization'
import { useGlossaryAutosave } from '../../hooks/useGlossaryAutosave'
import type { ProjectGlossaryTerm, ProjectLanguage } from '../../types'
import { GLOSSARY_KEY_PATTERN } from '../../utils/project-glossary.utils'

const NO_LANGUAGES: ProjectLanguage[] = []

/** Local row ids (React keys); never rendered. */
let lastRowId = 0
const newRowId = () => ++lastRowId

/** Asks the grid to show the term `key` (a new row when there is none); `id` makes each request distinct. */
export interface GlossaryFocusRequest {
  id: number
  key: string
}

/** How long a row shown by a focus request stays highlighted. */
const FOCUS_FLASH_MS = 2000

interface GlossaryPanelProps {
  projectId: string
  languages: ProjectLanguage[]
  canEdit: boolean
  /** Set to false while terms are unsaved, so the owner can keep the panel open. */
  closeGuardRef?: MutableRefObject<boolean>
  onClose?: () => void
  /** Shown at the end of the toolbar (the add language menu). */
  toolbarEnd?: ReactNode
  languagesPending?: boolean
  onSetDefaultLanguage?: (language: ProjectLanguage) => void
  onRemoveLanguage?: (language: ProjectLanguage) => void
  focusRequest?: GlossaryFocusRequest | null
  /** Attaches the term to the selected widget; the button is hidden without it. */
  onAttachKey?: (key: string, texts: Record<string, string>) => void
  /** Why attaching is not possible right now (no single widget selected…). */
  attachDisabledReason?: string
}

/** Glossary of the project as a spreadsheet: `{t.key}` in a widget text shows the term in the language in use. */
export function GlossaryPanel({
  projectId,
  languages = NO_LANGUAGES,
  focusRequest,
  ...editorProps
}: GlossaryPanelProps) {
  const { t } = useTranslation()
  const query = useProjectGlossary(projectId)
  // A focus request is applied once.
  const [handledFocusId, setHandledFocusId] = useState<number | null>(null)
  const pendingFocus = focusRequest && focusRequest.id !== handledFocusId ? focusRequest : null

  if (query.isLoading) {
    return (
      <div className="grid h-full place-items-center bg-background text-sm text-muted-foreground" role="status">
        <div className="flex items-center gap-2.5">
          <Spinner size={18} className="size-[18px] text-primary" />
          <span>{t('localization.loading')}</span>
        </div>
      </div>
    )
  }
  if (query.error) {
    return (
      <div className="grid h-full place-items-center bg-background p-6 text-center" role="alert">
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

  // Keep the editor mounted during saves so active edits and selection survive.
  return (
    <GlossaryEditor
      key={projectId}
      projectId={projectId}
      languages={languages}
      terms={query.data ?? []}
      focusRequest={pendingFocus}
      onFocusHandled={setHandledFocusId}
      {...editorProps}
    />
  )
}

/** The grid always ends with one empty row: typing in it adds a term. */
function withTrailingBlank(rows: GlossaryRow[]) {
  const last = rows.at(-1)
  return last && isBlank(last) ? rows : [...rows, { id: newRowId(), key: '', texts: {} }]
}

function toTerms(rows: readonly Pick<GlossaryRow, 'key' | 'texts'>[], languages: readonly ProjectLanguage[]) {
  return rows
    .filter((row) => !isBlank(row))
    .map((row): ProjectGlossaryTerm => ({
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
  onClose,
  toolbarEnd,
  languagesPending = false,
  onSetDefaultLanguage,
  onRemoveLanguage,
  focusRequest,
  onFocusHandled,
  onAttachKey,
  attachDisabledReason,
}: Omit<GlossaryPanelProps, 'languages'> & {
  languages: ProjectLanguage[]
  terms: ProjectGlossaryTerm[]
  onFocusHandled?: (id: number) => void
}) {
  const { t } = useTranslation()
  const translateGlossary = useTranslateGlossary(projectId)
  const gridRef = useRef<HTMLTableElement>(null)
  // A focus request is read once, when the grid is built: its row, or a new row holding its key.
  const [initial] = useState(() => {
    const stored = withTrailingBlank(terms.map((term) => ({ id: newRowId(), key: term.key, texts: { ...term.texts } })))
    const key = focusRequest?.key
    if (!key) return { rows: stored, focus: null }
    const existing = stored.find((row) => row.key === key)
    if (existing) return { rows: stored, focus: { id: existing.id, newTerm: false } }
    if (!canEdit) return { rows: stored, focus: null }
    const blank = stored[stored.length - 1]
    return {
      rows: withTrailingBlank([...stored.slice(0, -1), { ...blank, key }]),
      focus: { id: blank.id, newTerm: true },
    }
  })
  const [rows, setRows] = useState<GlossaryRow[]>(initial.rows)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<ReadonlySet<number>>(() => new Set())
  const [translatingIds, setTranslatingIds] = useState<ReadonlySet<number>>(() => new Set())
  const [armedId, setArmedId] = useState<number | null>(null)
  const [dragId, setDragId] = useState<number | null>(null)
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null)
  const [flashId, setFlashId] = useState<number | null>(initial.focus?.id ?? null)

  const defaultLocale = languages.find((language) => language.isDefault)?.locale ?? languages[0]?.locale
  const targetLocales = languages.filter((language) => language.locale !== defaultLocale).map((l) => l.locale)
  const storedTerms = useMemo(() => JSON.stringify(toTerms(terms, languages)), [languages, terms])
  const currentTerms = useMemo(() => toTerms(rows, languages), [languages, rows])

  const keyCounts = new Map<string, number>()
  for (const row of rows) {
    const key = row.key.trim()
    if (key) keyCounts.set(key, (keyCounts.get(key) ?? 0) + 1)
  }
  const keyError = (row: GlossaryRow) => {
    if (isBlank(row)) return undefined
    const key = row.key.trim()
    if (!key) return t('localization.glossary.keyRequired')
    if (!GLOSSARY_KEY_PATTERN.test(key)) return t('localization.glossary.keyInvalid')
    if ((keyCounts.get(key) ?? 0) > 1) return t('localization.glossary.keyDuplicate')
    return undefined
  }
  const keyErrors = new Map(rows.map((row) => [row.id, keyError(row)] as const))
  const hasErrors = [...keyErrors.values()].some(Boolean)

  const {
    dirty,
    saving,
    error: saveFailure,
    flush,
    retry,
  } = useGlossaryAutosave(projectId, currentTerms, storedTerms, canEdit && !hasErrors)
  const saveError = saveFailure ? getErrorMessage(saveFailure, t('localization.glossary.saveFailed')) : null

  const needle = search.trim().toLocaleLowerCase()
  const searching = Boolean(needle)
  const visibleRows = searching
    ? rows.filter(
        (row) =>
          !isBlank(row) &&
          (row.key.toLocaleLowerCase().includes(needle) ||
            Object.values(row.texts).some((text) => text.toLocaleLowerCase().includes(needle))),
      )
    : rows
  const selectableRows = visibleRows.filter((row) => !isBlank(row))
  // Row numbers follow the glossary order, also while searching.
  const rowNumbers = new Map(rows.filter((row) => !isBlank(row)).map((row, index) => [row.id, index + 1]))
  // Bulk actions only reach the selected rows the search shows.
  const visibleSelected: ReadonlySet<number> = new Set(
    selectableRows.filter((row) => selected.has(row.id)).map((row) => row.id),
  )
  const selectedCount = visibleSelected.size
  const allSelected = selectableRows.length > 0 && selectedCount === selectableRows.length
  const translatingSelection = [...visibleSelected].some((id) => translatingIds.has(id))

  useEffect(() => {
    if (closeGuardRef) closeGuardRef.current = !dirty
  }, [closeGuardRef, dirty])

  // A `{t.key}` clicked in a widget text: scroll to its row (built above) and focus it.
  useEffect(() => {
    if (!focusRequest) return
    onFocusHandled?.(focusRequest.id)
    const focus = initial.focus
    if (!focus) {
      toast.info(t('localization.glossary.keyNotFound', { key: focusRequest.key }))
      return
    }
    // A new term starts in the default-language text; an existing one at its key.
    const column = focus.newTerm
      ? Math.max(
          0,
          languages.findIndex((language) => language.locale === defaultLocale),
        ) + 1
      : 0
    const frame = window.requestAnimationFrame(() => {
      const input = gridRef.current?.querySelector<HTMLInputElement>(
        `tr[data-row-id="${focus.id}"] input[data-cell$=":${column}"]`,
      )
      input?.scrollIntoView({ block: 'center' })
      input?.focus()
    })
    const timer = window.setTimeout(() => setFlashId(null), FOCUS_FLASH_MS)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
    // Once, on mount: the request was applied when the rows were built.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const changeRow = (id: number, change: (row: GlossaryRow) => GlossaryRow) => {
    setRows((current) => withTrailingBlank(current.map((row) => (row.id === id ? change(row) : row))))
  }

  const deleteRows = (ids: ReadonlySet<number>) => {
    setRows((current) => withTrailingBlank(current.filter((row) => !ids.has(row.id))))
    setSelected((current) => new Set([...current].filter((id) => !ids.has(id))))
  }

  /** Enter / Shift+Enter move to the cell below / above, like a spreadsheet; Esc leaves the cell. */
  const moveFocus = (event: KeyboardEvent<HTMLInputElement>, rowIndex: number, column: number) => {
    if (event.key === 'Escape') {
      event.currentTarget.blur()
      return
    }
    if (event.key !== 'Enter') return
    event.preventDefault()
    const next = gridRef.current?.querySelector<HTMLInputElement>(
      `[data-cell="${rowIndex + (event.shiftKey ? -1 : 1)}:${column}"]`,
    )
    flush()
    next?.focus()
    next?.select()
  }

  /** AI fills the empty cells of `ids` from the default-language text (or the key); results are saved automatically. */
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

  const endDrag = () => {
    setArmedId(null)
    setDragId(null)
    setDropTarget(null)
  }

  const dragOver = (event: DragEvent<HTMLTableRowElement>, row: GlossaryRow) => {
    if (dragId === null || row.id === dragId) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const rect = event.currentTarget.getBoundingClientRect()
    // Nothing goes below the empty last row.
    const position = isBlank(row) || event.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
    if (dropTarget?.id !== row.id || dropTarget.position !== position) setDropTarget({ id: row.id, position })
  }

  const drop = (event: DragEvent<HTMLTableRowElement>) => {
    event.preventDefault()
    if (dragId !== null && dropTarget) {
      setRows((current) => {
        const moving = current.find((row) => row.id === dragId)
        if (!moving) return current
        const rest = current.filter((row) => row.id !== dragId)
        const index = rest.findIndex((row) => row.id === dropTarget.id)
        if (index < 0) return current
        rest.splice(index + (dropTarget.position === 'after' ? 1 : 0), 0, moving)
        return withTrailingBlank(rest)
      })
    }
    endDrag()
  }

  const headerCell =
    'h-9 border-b border-r border-border bg-muted px-2.5 text-left text-xs font-semibold normal-case tracking-normal text-muted-foreground'
  const bodyCell = 'relative border-b border-r border-border p-0'

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-background text-foreground">
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border bg-card px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Languages size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold tracking-tight">{t('localization.title')}</h2>
            <p className="truncate text-xs text-muted-foreground">
              {t('localization.glossary.termCount', { count: currentTerms.length })} ·{' '}
              {t('localization.languageCount', { count: languages.length })}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {canEdit && (
            <span role="status" aria-live="polite" className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {saving && <Spinner size={14} className="size-3.5" />}
              {t(
                saveError
                  ? 'localization.glossary.saveFailed'
                  : saving
                    ? 'localization.glossary.saving'
                    : dirty
                      ? 'localization.glossary.unsaved'
                      : 'localization.glossary.saved',
              )}
            </span>
          )}
          {onClose && (
            <SimpleTooltip content={t('localization.closeHint')}>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="h-9 w-9 text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={onClose}
                aria-label={t('localization.close')}
              >
                <X size={16} />
              </Button>
            </SimpleTooltip>
          )}
        </div>
      </header>

      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-muted/30 px-5 py-2.5">
        <div className="relative w-72 max-w-full">
          <Input
            aria-label={t('localization.glossary.searchLabel')}
            startIcon={<Search size={14} />}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('localization.glossary.searchPlaceholder')}
            className={cn('h-8 text-xs', search && 'pr-8')}
          />
          {search && (
            <SimpleTooltip content={t('common.clearSearch')}>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => setSearch('')}
                aria-label={t('common.clearSearch')}
                className="absolute right-0.5 top-0.5 h-7 w-7 text-muted-foreground hover:text-foreground"
              >
                <X size={13} />
              </Button>
            </SimpleTooltip>
          )}
        </div>

        {selectedCount > 0 && (
          <div className="flex items-center gap-1.5 border-l border-border pl-3">
            <span className="text-xs font-medium">
              {t('localization.glossary.selectedCount', { count: selectedCount })}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 px-2.5 text-xs"
              disabled={!canEdit || targetLocales.length === 0 || translatingSelection}
              onClick={() => void translateRows(visibleSelected)}
            >
              {translatingSelection ? (
                <Spinner size={13} className="size-[13px]" />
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
              className="h-7 gap-1.5 px-2.5 text-xs text-destructive hover:text-destructive"
              disabled={!canEdit}
              onClick={() => deleteRows(visibleSelected)}
            >
              <Trash2 size={13} aria-hidden="true" />
              <span>{t('localization.glossary.deleteSelected')}</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-muted-foreground"
              onClick={() => setSelected(new Set())}
            >
              {t('localization.glossary.clearSelection')}
            </Button>
          </div>
        )}

        <div className="ml-auto">{toolbarEnd}</div>
      </div>

      {saveError && (
        <Alert
          variant="destructive"
          className="shrink-0 rounded-none border-0 border-b border-destructive/20 bg-destructive/5 px-5 py-2 font-medium"
        >
          <AlertDescription>
            {saveError}
            <Button type="button" variant="outline" size="xs" onClick={retry}>
              {t('localization.retry')}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <GlossaryTable
        {...{
          gridRef,
          flush,
          headerCell,
          bodyCell,
          allSelected,
          selectedCount,
          selectableRows,
          setSelected,
          languages,
          canEdit,
          onSetDefaultLanguage,
          onRemoveLanguage,
          languagesPending,
          dirty,
          visibleRows,
          keyErrors,
          selected,
          translatingIds,
          searching,
          flashId,
          dragId,
          dropTarget,
          armedId,
          setDragId,
          dragOver,
          drop,
          endDrag,
          setArmedId,
          rowNumbers,
          onAttachKey,
          attachDisabledReason,
          changeRow,
          moveFocus,
          targetLocales,
          translateRows,
          deleteRows,
        }}
      />
    </div>
  )
}
