import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertCircle, Check, Code2, FileJson, RotateCcw, Save } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Textarea } from '@/common/components/ui/textarea'
import { cn } from '@/utils/cn'
import {
  analyzeDesignerJson,
  formatJsonSyntaxError,
  type JsonEditorAnalysis,
  type JsonEditorDocument,
  type JsonEditorIssue,
} from '../utils/json-editor.utils'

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

/** The user's edits and the persisted value they started from. */
interface Draft {
  text: string
  base: string
}

/** Issues shown at once; the rest are counted. */
const MAX_LISTED_ISSUES = 5

const DEFAULT_JSON = `{
  "screen": {
    "name": "New screen",
    "width": 1920,
    "height": 1080
  },
  "widgets": []
}`

function countLines(text: string): number {
  let lines = 1
  for (let index = 0; index < text.length; index += 1) if (text.charCodeAt(index) === 10) lines += 1
  return lines
}

/** Messages for a failed check: the syntax error, or the issues with their field paths. */
function analysisMessages(analysis: JsonEditorAnalysis): string[] {
  if (analysis.syntaxError) return [formatJsonSyntaxError(analysis.syntaxError)]
  return analysis.issues.map((issue) => issue.message)
}

function IssueList({ messages }: { messages: string[] }) {
  const { t } = useTranslation()
  const listed = messages.slice(0, MAX_LISTED_ISSUES)
  return (
    <ul className="min-w-0 space-y-0.5">
      {listed.map((message, index) => (
        <li key={index} className="break-words">
          {message}
        </li>
      ))}
      {messages.length > listed.length && (
        <li>{t('designer.jsonEditor.moreErrors', { count: messages.length - listed.length })}</li>
      )}
    </ul>
  )
}

const ERROR_BOX_CLASS_NAME =
  'flex gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-2 text-[11px] leading-4 text-destructive'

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
  const gutterRef = useRef<HTMLPreElement>(null)
  const lastFocusedIdRef = useRef<string | null>(null)
  const persistedValue = value || DEFAULT_JSON
  // A draft is never replaced by a newer persisted value; the user decides (see externalChange).
  const [draftState, setDraftState] = useState<Draft | null>(null)
  const [saveErrors, setSaveErrors] = useState<string[]>([])
  const [saveMessage, setSaveMessage] = useState<string | null>(null)
  const [isSavingFromPanel, setIsSavingFromPanel] = useState(false)

  const draft = draftState?.text ?? persistedValue
  const hasEditorChanges = draft !== persistedValue
  const externalChange = Boolean(draftState && hasEditorChanges && draftState.base !== persistedValue)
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
    const line = countLines(draft.slice(0, range.start)) - 1
    textarea.scrollTop = Math.max(0, line * 20 - textarea.clientHeight / 3)
  }, [draft, focusWidgetId])

  // Live feedback parses the document once, at a lower priority than typing.
  // Format and Save always check the latest draft synchronously.
  const deferredDraft = useDeferredValue(draft)
  const validation = useMemo(() => analyzeDesignerJson(deferredDraft, validate), [deferredDraft, validate])
  const validationPending = deferredDraft !== draft

  const setDraftText = (text: string) => setDraftState((current) => ({ text, base: current?.base ?? persistedValue }))

  /** The latest draft when it is valid; otherwise shows why and returns null. */
  const checkDraft = (): { document: JsonEditorDocument; issues: JsonEditorIssue[] } | null => {
    const analysis = analyzeDesignerJson(draft, validate)
    if (analysis.syntaxError || analysis.issues.length > 0 || analysis.document === null) {
      setSaveErrors(analysisMessages(analysis))
      return null
    }
    return { document: analysis.document, issues: analysis.issues }
  }

  const handleFormat = () => {
    setSaveErrors([])
    setSaveMessage(null)
    const checked = checkDraft()
    if (checked) setDraftText(JSON.stringify(checked.document, null, 2))
  }

  const handleReset = () => {
    setDraftState(null)
    setSaveErrors([])
    setSaveMessage(null)
  }

  const handleSave = async () => {
    setSaveErrors([])
    setSaveMessage(null)
    const checked = checkDraft()
    if (!checked) return

    const canonicalText = JSON.stringify(checked.document, null, 2)
    setIsSavingFromPanel(true)
    try {
      await onSave({ text: canonicalText, document: checked.document })
      setDraftState(null)
      setSaveMessage(t('designer.jsonEditor.savedAndApplied'))
    } catch (saveError) {
      setSaveErrors([saveError instanceof Error ? saveError.message : t('designer.jsonEditor.invalidJson')])
    } finally {
      setIsSavingFromPanel(false)
    }
  }

  const lineCount = countLines(draft)
  // One text node for the gutter instead of one element per line.
  const lineNumbers = useMemo(() => Array.from({ length: lineCount }, (_, index) => index + 1).join('\n'), [lineCount])
  const liveMessages = isDirty && !validationPending ? analysisMessages(validation) : []
  const liveSyntaxError = Boolean(validation.syntaxError)

  return (
    <section
      className={cn('flex min-h-0 flex-1 flex-col bg-card text-card-foreground', className)}
      aria-label={t('designer.jsonEditor.ariaLabel')}
    >
      <div className="flex items-center justify-between border-b border-border bg-muted/40 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <FileJson size={15} className="shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-foreground">{t('designer.jsonEditor.title')}</p>
            <p className="truncate text-[10px] text-muted-foreground">{t('designer.jsonEditor.appliesAfterSave')}</p>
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
        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
          <span className="font-mono">{t('designer.jsonEditor.lineCount', { count: lineCount })}</span>
          <span>{t('designer.jsonEditor.formatHint')}</span>
        </div>

        {externalChange && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-md border border-amber-300/60 bg-amber-50 p-2 text-[11px] leading-4 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
          >
            <span>{t('designer.jsonEditor.externalChange')}</span>
            <Button type="button" variant="outline" size="xs" onClick={handleReset} disabled={isBusy}>
              {t('designer.jsonEditor.loadLatest')}
            </Button>
          </div>
        )}

        <div className="relative flex min-h-0 flex-1 overflow-hidden rounded-xl border border-input bg-field shadow-xs transition-[border-color,box-shadow] focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/20">
          <pre
            ref={gutterRef}
            aria-hidden="true"
            className="m-0 select-none overflow-hidden border-r border-input bg-muted/50 px-2 py-2 text-right font-mono text-[11px] leading-5 text-muted-foreground"
          >
            {lineNumbers}
          </pre>
          <Textarea
            ref={textareaRef}
            value={draft}
            onChange={(event) => {
              setDraftText(event.target.value)
              setSaveErrors([])
              setSaveMessage(null)
            }}
            // The gutter follows the text as it scrolls.
            onScroll={(event) => {
              if (gutterRef.current) gutterRef.current.scrollTop = event.currentTarget.scrollTop
            }}
            disabled={isBusy}
            spellCheck={false}
            aria-label={t('designer.jsonEditor.sourceAriaLabel')}
            aria-invalid={liveMessages.length > 0 || saveErrors.length > 0 || undefined}
            aria-describedby={saveErrors.length > 0 ? 'screen-json-error' : undefined}
            className="min-h-[240px] flex-1 resize-none rounded-none border-0 bg-transparent p-2 font-mono text-[11px] leading-5 text-foreground shadow-none hover:bg-transparent focus-visible:border-0 focus-visible:bg-transparent focus-visible:ring-0"
          />
        </div>

        {saveErrors.length > 0 && (
          <div id="screen-json-error" role="alert" className={ERROR_BOX_CLASS_NAME}>
            <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <IssueList messages={saveErrors} />
          </div>
        )}

        {saveErrors.length === 0 && liveMessages.length > 0 && (
          <div
            role="status"
            className={
              liveSyntaxError
                ? ERROR_BOX_CLASS_NAME
                : 'flex gap-2 rounded-md border border-amber-300/60 bg-amber-50 p-2 text-[11px] leading-4 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
            }
          >
            <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              {!liveSyntaxError && <p className="font-medium">{t('designer.jsonEditor.structureWarning')}</p>}
              <IssueList messages={liveMessages} />
            </div>
          </div>
        )}

        {saveMessage && (
          <p className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-300" role="status">
            <Check size={13} aria-hidden="true" />
            {saveMessage}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            disabled={isBusy || !hasEditorChanges}
            className="h-8 px-2 text-[11px] text-muted-foreground hover:text-foreground"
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
