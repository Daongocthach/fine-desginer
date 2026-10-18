import { useEffect, useMemo, useState, type MutableRefObject } from 'react'
import { Loader2, Plus, Save, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { useProjectGlossary, usePutProjectGlossary } from '../../hooks/useProjectLocalization'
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
}

/** Shared terms of the project: `{t.key}` in a widget text shows the term in the language in use. */
export function GlossaryPanel({ projectId, languages = NO_LANGUAGES, canEdit, closeGuardRef }: GlossaryPanelProps) {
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
      canEdit={canEdit}
      closeGuardRef={closeGuardRef}
    />
  )
}

function toTerms(rows: readonly GlossaryRow[], languages: readonly ProjectLanguage[]): ProjectGlossaryTerm[] {
  return rows.map((row) => ({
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
}: {
  projectId: string
  languages: ProjectLanguage[]
  terms: ProjectGlossaryTerm[]
  canEdit: boolean
  closeGuardRef?: MutableRefObject<boolean>
}) {
  const { t } = useTranslation()
  const putGlossary = usePutProjectGlossary(projectId)
  const [rows, setRows] = useState<GlossaryRow[]>(() =>
    terms.map((term) => ({ id: newRowId(), key: term.key, texts: { ...term.texts } })),
  )
  const [saveError, setSaveError] = useState<string | null>(null)

  const storedTerms = useMemo(
    () =>
      toTerms(
        terms.map((term, index) => ({ id: index, key: term.key, texts: term.texts })),
        languages,
      ),
    [languages, terms],
  )
  const currentTerms = useMemo(() => toTerms(rows, languages), [languages, rows])
  const dirty = JSON.stringify(currentTerms) !== JSON.stringify(storedTerms)

  const keyCounts = new Map<string, number>()
  for (const row of rows) {
    const key = row.key.trim()
    if (key) keyCounts.set(key, (keyCounts.get(key) ?? 0) + 1)
  }
  const keyErrors = rows.map((row) => {
    const key = row.key.trim()
    if (!key) return t('localization.glossary.keyRequired')
    if (!GLOSSARY_KEY_PATTERN.test(key)) return t('localization.glossary.keyInvalid')
    if ((keyCounts.get(key) ?? 0) > 1) return t('localization.glossary.keyDuplicate')
    return undefined
  })
  const hasErrors = keyErrors.some(Boolean)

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

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-4 sm:p-5">
      <div className="flex shrink-0 flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">{t('localization.glossary.hint')}</p>
        <div className="flex items-center gap-2.5">
          {dirty && <span className="text-xs text-muted-foreground">{t('localization.glossary.unsaved')}</span>}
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

      {saveError && (
        <p role="alert" className="shrink-0 text-xs font-medium text-destructive">
          {saveError}
        </p>
      )}

      <div className="relative flex min-h-0 flex-1 overflow-auto rounded-xl border border-border bg-card shadow-xs">
        {rows.length === 0 ? (
          <p className="m-auto p-6 text-center text-sm text-muted-foreground">{t('localization.glossary.empty')}</p>
        ) : (
          <table className="w-full min-w-[640px] border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-muted text-left text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">{t('localization.glossary.keyLabel')}</th>
                {languages.map((language) => (
                  <th key={language.locale} className="px-3 py-2 font-medium">
                    {language.displayName}
                  </th>
                ))}
                <th className="w-12 px-3 py-2" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.id} className="border-t border-border align-top">
                  <td className="px-3 py-2">
                    <Input
                      aria-label={t('localization.glossary.keyLabel')}
                      value={row.key}
                      placeholder={t('localization.glossary.keyPlaceholder')}
                      error={keyErrors[index]}
                      disabled={!canEdit}
                      onChange={(event) => updateRow(row.id, { key: event.target.value })}
                      className="text-xs"
                    />
                    {row.key.trim() && !keyErrors[index] && (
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
                  <td className="px-3 py-2 text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      disabled={!canEdit}
                      aria-label={t('localization.glossary.deleteAria', { key: row.key.trim() || '—' })}
                      title={t('localization.glossary.deleteAria', { key: row.key.trim() || '—' })}
                      onClick={() => {
                        setSaveError(null)
                        setRows((current) => current.filter((item) => item.id !== row.id))
                      }}
                    >
                      <Trash2 size={13} />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
