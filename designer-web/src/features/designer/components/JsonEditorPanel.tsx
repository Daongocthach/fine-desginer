import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { AlertCircle, Check, Code2, FileJson, RotateCcw, Save } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Textarea } from '@/common/components/ui/textarea'
import { cn } from '@/utils/cn'
import { validateDesignerJson, type JsonEditorDocument } from '../utils/json-editor.utils'

export interface JsonEditorSavePayload {
  /** The canonical, pretty-printed JSON that should be persisted. */
  text: string
  /** The parsed document, ready to be applied to the designer store. */
  document: JsonEditorDocument
}

export interface JsonEditorValidationContext {
  path: string
  value: unknown
}

export interface JsonEditorPanelProps {
  /** Last JSON value successfully persisted by the parent. */
  value: string
  /** Called only after parsing and validation succeed and the user presses Save & apply. */
  onSave: (payload: JsonEditorSavePayload) => void | Promise<void>
  /** Optional project-specific validation. Return human-readable errors for invalid documents. */
  validate?: (document: JsonEditorDocument) => string[]
  disabled?: boolean
  saving?: boolean
  className?: string
  footer?: ReactNode
  focusWidgetId?: string | null
  documentDirty?: boolean
}

function formatError(error: unknown, t: TFunction) {
  if (error instanceof SyntaxError) return error.message
  if (error instanceof Error) return error.message
  return t('designer.jsonEditor.invalidJson')
}

const DEFAULT_JSON = `{
  "screen": {
    "name": "New screen",
    "width": 1920,
    "height": 1080
  },
  "widgets": []
}`

export function JsonEditorPanel({
  value,
  onSave,
  validate,
  disabled = false,
  saving = false,
  className,
  footer,
  focusWidgetId,
  documentDirty = false,
}: JsonEditorPanelProps) {
  const { t } = useTranslation()
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const lastFocusedIdRef = useRef<string | null>(null)
  const persistedValue = value || DEFAULT_JSON
  const [draftOverride, setDraftOverride] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)
  const [isSavingFromPanel, setIsSavingFromPanel] = useState(false)

  const draft = draftOverride ?? persistedValue
  const hasEditorChanges = draft !== persistedValue
  const isDirty = hasEditorChanges || documentDirty
  const isBusy = disabled || saving || isSavingFromPanel

  useEffect(() => {
    if (!focusWidgetId) {
      lastFocusedIdRef.current = null
      return
    }
    if (lastFocusedIdRef.current === focusWidgetId) return
    const textarea = textareaRef.current
    if (!textarea) return
    const needle = `"id": "${focusWidgetId}"`
    const idPosition = draft.indexOf(needle)
    if (idPosition < 0) return
    const range = findContainingJsonObject(draft, idPosition)
    if (!range) return
    lastFocusedIdRef.current = focusWidgetId
    textarea.focus()
    textarea.setSelectionRange(range.start, range.end)
    const line = draft.slice(0, range.start).split('\n').length - 1
    textarea.scrollTop = Math.max(0, line * 20 - textarea.clientHeight / 3)
  }, [draft, focusWidgetId])

  const validation = useMemo(() => {
    try {
      const document = JSON.parse(draft) as JsonEditorDocument
      return {
        document,
        errors: [...validateDesignerJson(document), ...(validate?.(document) ?? [])],
        parseError: null,
      }
    } catch {
      try {
        JSON.parse(draft)
        return { document: null, errors: [], parseError: null }
      } catch (parseError) {
        return { document: null, errors: [], parseError: formatError(parseError, t) }
      }
    }
  }, [draft, validate, t])

  const handleFormat = () => {
    setError(null)
    setSaveMessage(null)

    try {
      const document = JSON.parse(draft) as JsonEditorDocument
      const errors = [...validateDesignerJson(document), ...(validate?.(document) ?? [])]
      if (errors.length > 0) {
        setError(errors.join(' '))
        return
      }
      setDraftOverride(JSON.stringify(document, null, 2))
    } catch (parseError) {
      setError(formatError(parseError, t))
    }
  }

  const handleReset = () => {
    setDraftOverride(null)
    setError(null)
    setSaveMessage(null)
  }

  const handleSave = async () => {
    setError(null)
    setSaveMessage(null)

    let document: JsonEditorDocument
    try {
      document = JSON.parse(draft) as JsonEditorDocument
    } catch (parseError) {
      setError(formatError(parseError, t))
      return
    }

    const errors = [...validateDesignerJson(document), ...(validate?.(document) ?? [])]
    if (errors.length > 0) {
      setError(errors.join(' '))
      return
    }

    const canonicalText = JSON.stringify(document, null, 2)
    setIsSavingFromPanel(true)
    try {
      await onSave({ text: canonicalText, document })
      setDraftOverride(null)
      setSaveMessage(t('designer.jsonEditor.savedAndApplied'))
    } catch (saveError) {
      setError(formatError(saveError, t))
    } finally {
      setIsSavingFromPanel(false)
    }
  }

  const lineCount = Math.max(1, draft.split('\n').length)

  return (
    <section
      className={cn(
        'flex min-h-0 flex-1 flex-col bg-white text-slate-800 dark:bg-[#080e1a] dark:text-slate-200',
        className,
      )}
      aria-label={t('designer.jsonEditor.ariaLabel')}
    >
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800/80 dark:bg-[#09101d]">
        <div className="flex min-w-0 items-center gap-2">
          <FileJson size={15} className="shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
              {t('designer.jsonEditor.title')}
            </p>
            <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
              {t('designer.jsonEditor.appliesAfterSave')}
            </p>
          </div>
        </div>
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[10px] font-medium',
            isDirty
              ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
          )}
        >
          {isDirty ? t('designer.unsaved') : t('designer.saved')}
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
        <div className="flex items-center justify-between text-[10px] text-slate-500">
          <span className="font-mono">{t('designer.jsonEditor.lineCount', { count: lineCount })}</span>
          <span>{t('designer.jsonEditor.formatHint')}</span>
        </div>

        <div className="relative flex min-h-0 flex-1 overflow-hidden rounded-xl border border-input bg-field shadow-xs transition-[border-color,box-shadow] focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/20">
          <div className="select-none border-r border-input bg-slate-50 px-2 py-2 text-right font-mono text-[11px] leading-5 text-slate-400 dark:bg-[#0b1426] dark:text-slate-600">
            {Array.from({ length: lineCount }, (_, index) => (
              <div key={index}>{index + 1}</div>
            ))}
          </div>
          <Textarea
            ref={textareaRef}
            value={draft}
            onChange={(event) => {
              setDraftOverride(event.target.value)
              setError(null)
              setSaveMessage(null)
            }}
            disabled={isBusy}
            spellCheck={false}
            aria-label={t('designer.jsonEditor.sourceAriaLabel')}
            aria-describedby={error ? 'screen-json-error' : undefined}
            className="min-h-[240px] flex-1 resize-none rounded-none border-0 bg-transparent p-2 font-mono text-[11px] leading-5 text-slate-900 shadow-none hover:bg-transparent focus-visible:border-0 focus-visible:bg-transparent focus-visible:ring-0 dark:text-slate-200"
          />
        </div>

        {error && (
          <div
            id="screen-json-error"
            role="alert"
            className="flex gap-2 rounded-md border border-rose-200 bg-rose-50 p-2 text-[11px] leading-4 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          >
            <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {!error && isDirty && validation.parseError && (
          <div
            role="alert"
            className="flex gap-2 rounded-md border border-rose-200 bg-rose-50 p-2 text-[11px] leading-4 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          >
            <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{validation.parseError}</span>
          </div>
        )}

        {!error && !validation.parseError && validation.errors.length > 0 && (
          <p className="text-[11px] text-amber-700 dark:text-amber-300">{t('designer.jsonEditor.structureWarning')}</p>
        )}

        {saveMessage && (
          <p className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-300" role="status">
            <Check size={13} aria-hidden="true" />
            {saveMessage}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2 dark:border-slate-800/80">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            disabled={isBusy || !hasEditorChanges}
            className="h-8 px-2 text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <RotateCcw size={13} aria-hidden="true" />
            {t('designer.jsonEditor.revert')}
          </Button>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleFormat}
              disabled={isBusy}
              className="h-8 px-2 text-[11px]"
            >
              <Code2 size={13} aria-hidden="true" />
              {t('designer.jsonEditor.format')}
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleSave}
              disabled={isBusy || !isDirty}
              className="h-8 px-2 text-[11px]"
            >
              <Save size={13} aria-hidden="true" />
              {isBusy ? t('designer.saving') : t('designer.jsonEditor.saveAndApply')}
            </Button>
          </div>
        </div>
        {footer}
      </div>
    </section>
  )
}

function findContainingJsonObject(source: string, position: number): { start: number; end: number } | null {
  const objectStack: number[] = []
  let scanningString = false
  let scanningEscape = false
  for (let index = 0; index < position; index += 1) {
    const character = source[index]
    if (scanningString) {
      if (scanningEscape) scanningEscape = false
      else if (character === '\\') scanningEscape = true
      else if (character === '"') scanningString = false
      continue
    }
    if (character === '"') scanningString = true
    else if (character === '{') objectStack.push(index)
    else if (character === '}') objectStack.pop()
  }
  const start = objectStack.at(-1)
  if (start === undefined) return null

  let depth = 0
  let inString = false
  let escaped = false
  for (let index = start; index < source.length; index += 1) {
    const character = source[index]
    if (inString) {
      if (escaped) escaped = false
      else if (character === '\\') escaped = true
      else if (character === '"') inString = false
      continue
    }
    if (character === '"') {
      inString = true
      continue
    }
    if (character === '{') depth += 1
    if (character === '}') {
      depth -= 1
      if (depth === 0) return { start, end: index + 1 }
    }
  }
  return null
}
