import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type * as Monaco from 'monaco-editor'
import { AlertTriangle, Maximize2, Minimize2, Minus, Play } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogBar, DialogContent } from '@/common/components/ui/dialog'
import { Spinner } from '@/common/components/ui/spinner'
import { loadMonacoEditor } from '@/features/project-code/utils/code-editor-loader.utils'
import { selectResolvedTheme, useThemeStore } from '@/providers/theme'
import { cn } from '@/utils/cn'
import { useExecuteRuntimeSql } from '../hooks/useRuntimeAdmin'
import { getRuntimeSqlErrorDetails } from '../services/runtime.service'
import type { RuntimeSchemaTable, RuntimeSqlResponseDto } from '../types/runtime.types'
import { addSqlHistory, clearSqlHistory, getSqlHistory, isDangerousSql } from '../utils/runtime-sql.utils'
import { Textarea } from '@/common/components/ui/textarea'
import { RuntimeQueryToolbar } from './RuntimeQueryToolbar'
import { RuntimeQueryResults } from './RuntimeQueryResults'
import { WORKSPACE_DIALOG_SIZE } from '@/common/components/ui/dialog-sizes'

const Editor = lazy(loadMonacoEditor)

const SQL_KEYWORDS = [
  'SELECT',
  'FROM',
  'WHERE',
  'INSERT INTO',
  'VALUES',
  'UPDATE',
  'SET',
  'DELETE FROM',
  'CREATE TABLE',
  'ALTER TABLE',
  'DROP TABLE',
  'JOIN',
  'LEFT JOIN',
  'INNER JOIN',
  'GROUP BY',
  'ORDER BY',
  'HAVING',
  'LIMIT',
  'OFFSET',
  'PRIMARY KEY',
  'NOT NULL',
  'DEFAULT',
  'AND',
  'OR',
  'IN',
  'NOT',
  'IS NULL',
  'IS NOT NULL',
  'COUNT',
  'DISTINCT',
]

export interface RuntimeQueryToolDialogProps {
  projectId: string
  open: boolean
  onClose: () => void
  initialSql?: string
  autoRun?: boolean
  schemaTables?: RuntimeSchemaTable[]
}

/**
 * Full-featured SQL Query Tool dialog (pgAdmin style) for runtime.db:
 * Monaco SQL editor, schema auto-completion, execute selection or all,
 * confirmation for dangerous statements, and rich results tabs.
 */
export function RuntimeQueryToolDialog({
  projectId,
  open,
  onClose,
  initialSql = '',
  autoRun = false,
  schemaTables = [],
}: RuntimeQueryToolDialogProps) {
  const { t } = useTranslation()
  const theme = useThemeStore(selectResolvedTheme)
  const editorTheme = theme === 'dark' ? 'vs-dark' : 'vs'

  const [sql, setSql] = useState(initialSql)
  const [maxRows, setMaxRows] = useState(100)
  const [isMinimized, setIsMinimized] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [history, setHistory] = useState<string[]>(() => getSqlHistory(projectId))
  const [confirmDangerousSql, setConfirmDangerousSql] = useState<string | null>(null)

  const [queryResponse, setQueryResponse] = useState<RuntimeSqlResponseDto | null>(null)
  const [queryError, setQueryError] = useState<{
    message: string
    statementIndex?: number
    startLine?: number
  } | null>(null)

  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null)
  const monacoRef = useRef<typeof Monaco | null>(null)
  const decorationsRef = useRef<string[]>([])

  const executeMutation = useExecuteRuntimeSql(projectId)

  // Register SQL completion provider with schema tables & columns
  useEffect(() => {
    if (!monacoRef.current) return
    const monaco = monacoRef.current

    const provider = monaco.languages.registerCompletionItemProvider('sql', {
      provideCompletionItems: (model, position) => {
        const word = model.getWordUntilPosition(position)
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        }

        const suggestions: Monaco.languages.CompletionItem[] = [
          ...schemaTables.map((tbl) => ({
            label: tbl.name,
            kind: monaco.languages.CompletionItemKind.Class,
            insertText: `"${tbl.name}"`,
            detail: `Table (${tbl.rowCount} rows)`,
            range,
          })),
          ...schemaTables.flatMap((tbl) =>
            (tbl.columns ?? []).map((col) => ({
              label: col.name,
              kind: monaco.languages.CompletionItemKind.Field,
              insertText: `"${col.name}"`,
              detail: `${tbl.name}.${col.name} (${col.type || 'TEXT'})`,
              range,
            })),
          ),
          ...SQL_KEYWORDS.map((kw) => ({
            label: kw,
            kind: monaco.languages.CompletionItemKind.Keyword,
            insertText: kw,
            range,
          })),
        ]

        return { suggestions }
      },
    })

    return () => provider.dispose()
  }, [schemaTables])

  const executeCode = async (codeToRun: string) => {
    const trimmed = codeToRun.trim()
    if (!trimmed) return

    setQueryError(null)
    try {
      const res = await executeMutation.mutateAsync({ sql: trimmed, maxRows })
      setQueryResponse(res)
      addSqlHistory(projectId, trimmed)
      setHistory(getSqlHistory(projectId))

      // Clear editor error decorations
      if (editorRef.current) {
        decorationsRef.current = editorRef.current.deltaDecorations(decorationsRef.current, [])
      }
    } catch (err) {
      const details = getRuntimeSqlErrorDetails(err)
      const errorObj = {
        message: details?.message || (err instanceof Error ? err.message : t('runtime.sqlTool.executeFailed')),
        statementIndex: details?.statementIndex,
        startLine: details?.startLine,
      }
      setQueryError(errorObj)
      setQueryResponse(null)

      // Highlight error line in editor
      if (editorRef.current && monacoRef.current && details?.startLine) {
        const line = details.startLine
        decorationsRef.current = editorRef.current.deltaDecorations(decorationsRef.current, [
          {
            range: new monacoRef.current.Range(line, 1, line, 1),
            options: {
              isWholeLine: true,
              className: 'bg-destructive/20 border-l-2 border-destructive',
            },
          },
        ])
        editorRef.current.revealLineInCenter(line)
      }
    }
  }

  const handleRun = () => {
    let codeToRun = sql
    if (editorRef.current) {
      const selection = editorRef.current.getSelection()
      const model = editorRef.current.getModel()
      if (selection && model && !selection.isEmpty()) {
        const selectedText = model.getValueInRange(selection).trim()
        if (selectedText) codeToRun = selectedText
      }
    }

    if (!codeToRun.trim()) return

    // Dangerous statement confirmation check
    if (isDangerousSql(codeToRun)) {
      setConfirmDangerousSql(codeToRun)
      return
    }

    executeCode(codeToRun)
  }

  const handleEditorMount = (editor: Monaco.editor.IStandaloneCodeEditor, monaco: typeof Monaco) => {
    editorRef.current = editor
    monacoRef.current = monaco

    // Shortcut: Ctrl+Enter / Cmd+Enter to run
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      handleRun()
    })

    // Auto-run if requested
    if (autoRun && initialSql) {
      setTimeout(() => {
        executeCode(initialSql)
      }, 100)
    }
  }

  const handleSelectHistory = (historySql: string) => {
    setSql(historySql)
    if (editorRef.current) {
      editorRef.current.setValue(historySql)
    }
  }

  const handleClearHistory = () => {
    clearSqlHistory(projectId)
    setHistory([])
  }

  return (
    <>
      <Dialog open={open} onOpenChange={(val) => !val && onClose()}>
        <DialogContent
          showCloseButton={false}
          aria-describedby={undefined}
          className={cn(
            'flex flex-col gap-0 p-0 transition-all duration-200 border-border bg-background shadow-2xl',
            isFullscreen
              ? 'inset-0 left-0 top-0 h-dvh w-screen max-w-none translate-x-0 translate-y-0 rounded-none'
              : WORKSPACE_DIALOG_SIZE,
            isMinimized && 'h-auto',
          )}
        >
          <DialogBar
            title={t('runtime.sqlTool.title')}
            onClose={onClose}
            actions={
              <>
                <RuntimeQueryToolbar
                  maxRows={maxRows}
                  history={history}
                  onMaxRowsChange={setMaxRows}
                  onSelectHistory={handleSelectHistory}
                  onClearHistory={handleClearHistory}
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={executeMutation.isPending}
                  onClick={handleRun}
                  className="gap-1.5"
                >
                  {executeMutation.isPending ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <Play className="size-3.5 fill-current" />
                  )}
                  <span>{t('runtime.sqlTool.run')}</span>
                  <span className="hidden text-3xs opacity-80 sm:inline">(Ctrl+Enter)</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('runtime.sqlTool.minimize')}
                  onClick={() => setIsMinimized((value) => !value)}
                >
                  <Minus className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('runtime.fullscreen')}
                  onClick={() => {
                    setIsFullscreen((value) => !value)
                    setIsMinimized(false)
                  }}
                >
                  {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                </Button>
              </>
            }
          />
          <div className={cn('flex min-h-0 flex-1 flex-col', isMinimized && 'hidden')}>
            {/* Main Area: Split Editor (top) & Results (bottom) */}
            <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
              {/* Editor Area (~45% height) */}
              <div className="relative h-[38%] min-h-[160px] shrink-0 overflow-hidden rounded-lg border border-border bg-muted/10">
                <Suspense
                  fallback={
                    <Textarea
                      aria-label={t('runtime.sqlTool.title')}
                      value={sql}
                      onChange={(event) => setSql(event.target.value)}
                      onKeyDown={(event) => {
                        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                          event.preventDefault()
                          handleRun()
                        }
                      }}
                      className="h-full resize-none border-0 font-mono text-sm"
                    />
                  }
                >
                  <Editor
                    height="100%"
                    width="100%"
                    language="sql"
                    value={sql}
                    theme={editorTheme}
                    onChange={(val) => setSql(val ?? '')}
                    onMount={handleEditorMount}
                    options={{
                      minimap: { enabled: false },
                      lineNumbers: 'on',
                      fontSize: 13,
                      tabSize: 2,
                      automaticLayout: true,
                      scrollBeyondLastLine: false,
                      suggestOnTriggerCharacters: true,
                      quickSuggestions: true,
                    }}
                  />
                </Suspense>
              </div>

              {/* Results Area (~55% height) */}
              <div className="min-h-0 flex-1 overflow-hidden rounded-lg border border-border">
                <RuntimeQueryResults response={queryResponse} error={queryError} />
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dangerous SQL Confirmation Dialog */}
      <AlertDialog
        open={Boolean(confirmDangerousSql)}
        onOpenChange={(openVal) => !openVal && setConfirmDangerousSql(null)}
      >
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-warning">
              <AlertTriangle className="size-5 shrink-0" />
              <AlertDialogTitle>{t('runtime.sqlTool.dangerousWarningTitle')}</AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs pt-1">
              {t('runtime.sqlTool.dangerousWarningDesc')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="max-h-32 overflow-auto rounded bg-muted/60 p-2 font-mono text-2xs">{confirmDangerousSql}</div>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const code = confirmDangerousSql
                setConfirmDangerousSql(null)
                if (code) executeCode(code)
              }}
              className="bg-warning text-warning-foreground hover:bg-warning/90"
            >
              <Play size={16} aria-hidden="true" />
              {t('runtime.sqlTool.confirmRun')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
