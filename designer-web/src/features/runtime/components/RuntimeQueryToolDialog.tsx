import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type * as Monaco from 'monaco-editor'
import {
  AlertTriangle,
  History,
  Maximize2,
  Minimize2,
  Play,
  Terminal,
  Trash2,
  X,
} from 'lucide-react'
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/common/components/ui/select'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { loadMonacoEditor } from '@/features/project-code/utils/code-editor-loader.utils'
import { selectResolvedTheme, useThemeStore } from '@/providers/theme'
import { cn } from '@/utils/cn'
import { useExecuteRuntimeSql } from '../hooks/useRuntimeAdmin'
import { getRuntimeSqlErrorDetails } from '../services/runtime.service'
import type { RuntimeSchemaTable, RuntimeSqlResponseDto } from '../types/runtime.types'
import {
  addSqlHistory,
  clearSqlHistory,
  getSqlHistory,
  isDangerousSql,
} from '../utils/runtime-sql.utils'
import { RuntimeQueryResults } from './RuntimeQueryResults'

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
  const [maxRows, setMaxRows] = useState(1000)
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

  const handleEditorMount = (
    editor: Monaco.editor.IStandaloneCodeEditor,
    monaco: typeof Monaco,
  ) => {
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
          className={cn(
            'flex flex-col p-0 gap-0 transition-all duration-200 border-border bg-background shadow-2xl',
            isFullscreen
              ? 'fixed inset-0 h-screen w-screen max-w-none rounded-none'
              : 'h-[92vh] max-w-7xl w-[95vw] rounded-xl',
          )}
        >
          {/* Header */}
          <DialogHeader className="flex flex-row items-center justify-between border-b border-border px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Terminal className="size-4 text-primary shrink-0" />
              <DialogTitle className="text-sm font-semibold">
                {t('runtime.sqlTool.title')}
              </DialogTitle>
              <DialogDescription className="sr-only">
                {t('runtime.sqlTool.title')}
              </DialogDescription>
            </div>

            {/* Toolbar */}
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="default"
                disabled={executeMutation.isPending}
                onClick={handleRun}
                className="h-7 gap-1.5 px-3 text-xs font-medium"
              >
                {executeMutation.isPending ? (
                  <Spinner className="size-3.5" />
                ) : (
                  <Play className="size-3.5 fill-current" />
                )}
                <span>{t('runtime.sqlTool.run')}</span>
                <span className="text-3xs opacity-80 hidden sm:inline">(Ctrl+Enter)</span>
              </Button>

              {/* History Dropdown */}
              <DropdownMenu>
                <SimpleTooltip content={t('runtime.sqlTool.history')}>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="sm" className="h-7 px-2">
                      <History className="size-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                </SimpleTooltip>
                <DropdownMenuContent align="end" className="w-80 max-h-72 overflow-y-auto">
                  {history.length === 0 ? (
                    <div className="p-3 text-center text-xs text-muted-foreground italic">
                      {t('runtime.sqlTool.noHistory')}
                    </div>
                  ) : (
                    <>
                      {history.map((item, idx) => (
                        <DropdownMenuItem
                          key={idx}
                          onClick={() => handleSelectHistory(item)}
                          className="font-mono text-2xs truncate"
                          title={item}
                        >
                          <span className="truncate">{item.replace(/\s+/g, ' ')}</span>
                        </DropdownMenuItem>
                      ))}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={handleClearHistory}
                        className="text-destructive focus:text-destructive text-2xs"
                      >
                        <Trash2 className="size-3 mr-2" />
                        {t('runtime.sqlTool.clearHistory')}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Max Rows Select */}
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="text-2xs hidden sm:inline">{t('runtime.sqlTool.maxRows')}:</span>
                <Select
                  value={String(maxRows)}
                  onValueChange={(val) => setMaxRows(Number(val))}
                >
                  <SelectTrigger className="h-7 w-20 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="100">100</SelectItem>
                    <SelectItem value="500">500</SelectItem>
                    <SelectItem value="1000">1000</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Fullscreen Toggle */}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setIsFullscreen((prev) => !prev)}
                className="size-7"
              >
                {isFullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
              </Button>

              {/* Close Button */}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onClose}
                className="size-7"
              >
                <X className="size-4" />
              </Button>
            </div>
          </DialogHeader>

          {/* Main Area: Split Editor (top) & Results (bottom) */}
          <div className="flex-1 flex flex-col min-h-0">
            {/* Editor Area (~45% height) */}
            <div className="h-[45%] min-h-[160px] relative border-b border-border">
              <Suspense
                fallback={
                  <div className="flex h-full w-full items-center justify-center gap-2 bg-muted/20 text-xs text-muted-foreground">
                    <Spinner className="size-4" />
                    <span>{t('runtime.sqlTool.loadingEditor')}</span>
                  </div>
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
            <div className="flex-1 min-h-0">
              <RuntimeQueryResults response={queryResponse} error={queryError} />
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
          <div className="max-h-32 overflow-auto rounded bg-muted/60 p-2 font-mono text-2xs">
            {confirmDangerousSql}
          </div>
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
              {t('runtime.sqlTool.confirmRun')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
