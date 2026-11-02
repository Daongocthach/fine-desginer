import { confirmDialog } from '@/common/components/feedback'
import { lazy, Suspense, useState, useRef, useEffect, useCallback, useMemo } from 'react'
import type { TFunction } from 'i18next'
import { Trans, useTranslation } from 'react-i18next'
import type { OnMount } from '@monaco-editor/react'
import type * as MonacoType from 'monaco-editor'
import {
  Code2,
  FileCode2,
  AlignLeft,
  Maximize2,
  Minimize2,
  Sun,
  Moon,
  WrapText,
  PanelRight,
  Save,
  Trash2,
  X,
  Layers,
  HelpCircle,
  AlertTriangle,
  Info,
  Play,
} from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Separator } from '@/common/components/ui/separator'
import { Spinner } from '@/common/components/ui/spinner'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { Badge } from '@/common/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { toast } from '@/common/components/ui/sonner'
import { selectResolvedTheme, useThemeStore } from '@/providers/theme'
import { ApiError } from '@/services/api'
import { useDeleteCodeAsset, useProjectCode, useSaveCodeAsset } from '../hooks/useProjectCode'
import type { CodeAsset, CodeUsage } from '../types'
import { parseScriptExports } from '../utils/script-exports'
import { ScriptTestRunPanel } from './ScriptTestRunPanel'
import { INLINE_HTML_MAX_LENGTH, INLINE_HTML_NAME_MAX_LENGTH } from '../utils/inline-html.utils'
import { loadMonacoEditor } from '../utils/code-editor-loader.utils'
import { useProjectTags } from '@/features/tags/hooks'
import {
  HTML_TAG_MARKER_OWNER,
  htmlTagMarkers,
  registerHtmlTagLanguageFeatures,
  setHtmlTagCatalog,
  type HtmlTagEditorTexts,
} from '../utils/html-tag-editor.utils'

// Monaco loads on its own (preloaded once the browser is idle); until then the code is
// edited in a plain text area, so the dialog opens at once.
const Editor = lazy(loadMonacoEditor)

/** Content of a new file: a styled card for HTML, a `main` handler for scripts. */
function starterSource(kind: CodeAsset['kind'], t: TFunction): string {
  if (kind === 'HTML') {
    return [
      '<style>',
      '  .card {',
      '    margin: 0;',
      '    font-family: system-ui, sans-serif;',
      '    padding: 16px;',
      '    border-radius: 8px;',
      '    background: rgba(255, 255, 255, 0.05);',
      '    border: 1px solid rgba(255, 255, 255, 0.1);',
      '  }',
      '  .title {',
      '    font-size: 16px;',
      '    font-weight: 600;',
      '    margin: 0 0 8px 0;',
      '  }',
      '  .val {',
      '    font-size: 24px;',
      '    font-weight: bold;',
      '    color: #38bdf8;',
      '  }',
      '</style>',
      '',
      '<div class="card">',
      '  <div class="title">SCADA Widget</div>',
      `  <div class="val" data-value="value">${t('codeEditor.templates.noData')}</div>`,
      '</div>',
      '',
    ].join('\n')
  }
  return [
    '/**',
    ` * ${t('codeEditor.templates.handlerComment')}`,
    ' * @param {ScadaContext} ctx',
    ' */',
    'export async function main(ctx) {',
    '  const eventType = ctx.event?.type || "unknown";',
    `  ctx.setText(${JSON.stringify(t('codeEditor.templates.eventMessage'))} + eventType);`,
    `  ctx.log(${JSON.stringify(t('scripts.template.logMessage'))}, ctx.values);`,
    `  // ${t('scripts.template.writeTagComment')}`,
    '  // await ctx.writeTag("<tag-id>", true);',
    `  // ${t('scripts.template.setVarComment')}`,
    '  // await ctx.setVar("lastEvent", eventType);',
    `  // ${t('scripts.template.widgetComment')}`,
    '  // ctx.widget("Pump 1").set({ background: "#16a34a" });',
    '}',
    '',
  ].join('\n')
}

const CODE_CLASS_NAME = 'rounded bg-muted px-1.5 py-0.5 text-foreground font-mono'

/** Marker owners: live parse of the editor content, and the last server rejection. */
/** Monaco needs a literal family name; keep in sync with `--font-mono` in globals.css. */
const MONACO_FONT_FAMILY = "'JetBrains Mono Variable', ui-monospace, monospace"

/** Surface colours of Monaco's built-in themes, so the frame around the editor matches it. */
const MONACO_SURFACES: Record<'vs-dark' | 'light', { background: string; foreground: string; statusBar?: string }> = {
  'vs-dark': { background: '#1e1e1e', foreground: '#d4d4d4', statusBar: '#181818' },
  light: { background: '#ffffff', foreground: '#000000' },
}

const SYNTAX_MARKER_OWNER = 'fine-syntax'
const SAVE_MARKER_OWNER = 'fine-save'

/** "Pump 1 (Main)", "Main (screen)", "Project start": where a usage is, for confirmations. */
function usageLabel(usage: CodeUsage, t: TFunction): string {
  const what = usage.kind === 'startup' ? t('scripts.usage.startup') : usage.widgetName || usage.screenName || ''
  const where =
    usage.kind === 'widget' && usage.screenName
      ? ` (${usage.screenName})`
      : usage.kind === 'screen'
        ? ` (${t('scripts.usage.screen')})`
        : ''
  const call = usage.function ? ` → ${usage.function}()` : ''
  return `${what}${where}${call}`
}
const INLINE_CODE_CLASS_NAME = 'rounded bg-muted px-1 text-foreground font-mono'

/** Code kept inside the widget config instead of a project code asset. */
export interface InlineCodeValue {
  name: string
  source: string
}

export function CodeEditorDialog({
  projectId,
  asset,
  kind,
  onClose,
  canEdit = true,
  inline,
  onInlineSave,
}: {
  projectId: string
  asset?: CodeAsset
  kind: CodeAsset['kind']
  onClose: () => void
  canEdit?: boolean
  /** When set, the editor edits this value and saves through `onInlineSave` (no asset is created). */
  inline?: InlineCodeValue
  onInlineSave?: (value: InlineCodeValue) => void
}) {
  const { t } = useTranslation()
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  const [isFullscreen, setIsFullscreen] = useState(true)
  const [editorTheme, setEditorTheme] = useState<'vs-dark' | 'light'>(resolvedTheme === 'dark' ? 'vs-dark' : 'light')
  const [wordWrap, setWordWrap] = useState(true)
  const [showMinimap, setShowMinimap] = useState(true)
  const [showHelp, setShowHelp] = useState(false)

  const [baseRevision] = useState(asset?.revision)
  const initial = inline ?? (asset ? { name: asset.name, source: asset.source } : undefined)
  const [name, setName] = useState(initial?.name || (kind === 'HTML' ? 'card.html' : 'actions.js'))
  const [source, setSource] = useState(() => initial?.source || starterSource(kind, t))

  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 })
  const [selectionCount, setSelectionCount] = useState(0)

  const [confirmDelete, setConfirmDelete] = useState(false)
  const [showTestRun, setShowTestRun] = useState(false)
  const projectCode = useProjectCode(projectId)
  // HTML names tags (`fine.readTag`, `data-tag`): the editor suggests and checks them.
  const tagsQuery = useProjectTags(projectId, kind === 'HTML')
  const projectTags = kind === 'HTML' ? tagsQuery.data : undefined
  const [editorReady, setEditorReady] = useState(false)
  const tagTexts = useMemo<HtmlTagEditorTexts>(
    () => ({
      readTag: t('codeEditor.fineApi.readTag'),
      subscribe: t('codeEditor.fineApi.subscribe'),
      writeTag: t('codeEditor.fineApi.writeTag'),
      tagMissing: (tagName) => t('codeEditor.fineApi.tagMissing', { name: tagName }),
      tagAmbiguous: (tagName) => t('codeEditor.fineApi.tagAmbiguous', { name: tagName }),
      tagReadOnly: (tagName) => t('codeEditor.fineApi.tagReadOnly', { name: tagName }),
      dataType: t('codeEditor.fineApi.dataType'),
      unit: t('codeEditor.fineApi.unit'),
      address: t('codeEditor.fineApi.address'),
      access: t('codeEditor.fineApi.access'),
    }),
    [t],
  )

  const editorRef = useRef<MonacoType.editor.IStandaloneCodeEditor | null>(null)
  const monacoRef = useRef<typeof MonacoType | null>(null)
  const handleSaveRef = useRef<() => void>(undefined)

  const save = useSaveCodeAsset(projectId)
  const remove = useDeleteCodeAsset(projectId)
  const pending = save.isPending || remove.isPending
  const dirty = name !== (initial?.name ?? '') || source !== (initial?.source ?? '')

  async function close() {
    if (pending) return
    if (!dirty || (await confirmDialog({ message: t('codeEditor.discardConfirm'), destructive: true }))) {
      onClose()
    }
  }

  const persist = useCallback(async () => {
    if (!name.trim()) {
      toast.error(t('codeEditor.nameRequired'))
      return
    }
    if (onInlineSave) {
      if (source.length > INLINE_HTML_MAX_LENGTH || name.trim().length > INLINE_HTML_NAME_MAX_LENGTH) {
        toast.error(t('codeEditor.sourceTooLong', { max: INLINE_HTML_MAX_LENGTH }))
        return
      }
      onInlineSave({ name: name.trim(), source })
      toast.success(t('codeEditor.toast.saved'))
      onClose()
      return
    }
    // One retry with `force` after the user confirms a breaking change.
    const attempt = async (force: boolean): Promise<void> => {
      try {
        await save.mutateAsync({
          id: asset?.id,
          revision: baseRevision,
          kind,
          name: name.trim(),
          source,
          ...(force ? { force: true } : {}),
        })
        toast.success(asset ? t('codeEditor.toast.saved') : t('codeEditor.toast.created'))
        onClose()
      } catch (error) {
        if (!(error instanceof ApiError)) return
        const data = error.data
        // Syntax error found by the server: mark it in the editor.
        if (error.code === 'SCRIPT_SYNTAX_ERROR' && typeof data.line === 'number' && monacoRef.current) {
          const model = editorRef.current?.getModel()
          if (model)
            monacoRef.current.editor.setModelMarkers(model, SAVE_MARKER_OWNER, [
              {
                severity: monacoRef.current.MarkerSeverity.Error,
                message: String(data.error ?? error.message),
                startLineNumber: data.line,
                startColumn: typeof data.column === 'number' ? data.column : 1,
                endLineNumber: data.line,
                endColumn: (typeof data.column === 'number' ? data.column : 1) + 1,
              },
            ])
          editorRef.current?.revealLineInCenter(data.line)
        }
        // Breaking change for actions or importing scripts: list them and offer to save anyway.
        if (!force && (error.code === 'SCRIPT_FUNCTION_IN_USE' || error.code === 'SCRIPT_IMPORTED')) {
          const affected =
            error.code === 'SCRIPT_FUNCTION_IN_USE'
              ? ((data.usages as CodeUsage[] | undefined) ?? []).map((usage) => usageLabel(usage, t))
              : ((data.importedBy as string[] | undefined) ?? [])
          const confirmed = await confirmDialog({
            title:
              error.code === 'SCRIPT_FUNCTION_IN_USE'
                ? t('scripts.save.functionInUseTitle')
                : t('scripts.save.importedTitle'),
            message:
              error.code === 'SCRIPT_FUNCTION_IN_USE'
                ? t('scripts.save.functionInUseMessage', {
                    functions: ((data.missing as string[] | undefined) ?? []).join(', '),
                    list: affected.join('; '),
                  })
                : t('scripts.save.importedMessage', { list: affected.join('; ') }),
            confirmLabel: t('scripts.save.saveAnyway'),
            destructive: true,
          })
          if (confirmed) {
            save.reset()
            await attempt(true)
          }
        }
      }
    }
    await attempt(false)
  }, [asset, baseRevision, kind, name, onClose, onInlineSave, save, source, t])

  const handleSave = useCallback(() => {
    if (!canEdit || pending || !dirty || !name.trim()) return
    void persist()
  }, [canEdit, pending, dirty, name, persist])

  // Live syntax check of scripts (same parser as the server); the server also checks on save.
  const analysis = kind === 'SCRIPT' && !inline ? parseScriptExports(source) : undefined
  const syntaxError = analysis?.syntaxError
  useEffect(() => {
    const monaco = monacoRef.current
    const model = editorRef.current?.getModel()
    if (!monaco || !model) return
    monaco.editor.setModelMarkers(model, SAVE_MARKER_OWNER, [])
    monaco.editor.setModelMarkers(
      model,
      SYNTAX_MARKER_OWNER,
      syntaxError
        ? [
            {
              severity: monaco.MarkerSeverity.Error,
              message: syntaxError.message,
              startLineNumber: syntaxError.line,
              startColumn: syntaxError.column,
              endLineNumber: syntaxError.line,
              endColumn: syntaxError.column + 1,
            },
          ]
        : [],
    )
  }, [syntaxError])

  useEffect(() => {
    if (!projectTags) return
    setHtmlTagCatalog({ tags: projectTags, texts: tagTexts })
    return () => setHtmlTagCatalog(undefined)
  }, [projectTags, tagTexts])

  // Tag names of the HTML that are not tags of the project.
  useEffect(() => {
    const monaco = monacoRef.current
    const model = editorRef.current?.getModel()
    if (!editorReady || !monaco || !model) return
    monaco.editor.setModelMarkers(
      model,
      HTML_TAG_MARKER_OWNER,
      projectTags ? htmlTagMarkers(monaco, model, projectTags, tagTexts) : [],
    )
  }, [editorReady, projectTags, source, tagTexts])

  useEffect(() => {
    handleSaveRef.current = handleSave
  }, [handleSave])

  const handleFormat = useCallback(async () => {
    if (!editorRef.current) return
    try {
      const action = editorRef.current.getAction('editor.action.formatDocument')
      if (action) {
        await action.run()
        toast.success(t('codeEditor.toast.formatted'))
      } else {
        toast.info(t('codeEditor.toast.formatUnsupported'))
      }
    } catch (err) {
      console.warn('Format error:', err)
      toast.error(t('codeEditor.toast.formatFailed'))
    }
  }, [t])

  const handleEditorDidMount: OnMount = (editor, monaco) => {
    editorRef.current = editor
    monacoRef.current = monaco
    if (kind === 'HTML') registerHtmlTagLanguageFeatures(monaco)
    setEditorReady(true)

    // Lắng nghe vị trí con trỏ & vùng chọn
    editor.onDidChangeCursorPosition((e) => {
      setCursorPos({ line: e.position.lineNumber, col: e.position.column })
    })

    editor.onDidChangeCursorSelection((e) => {
      const model = editor.getModel()
      if (model) {
        const selectedText = model.getValueInRange(e.selection)
        setSelectionCount(selectedText.length)
      }
    })

    // Phím tắt Ctrl+S / Cmd+S để lưu code
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      handleSaveRef.current?.()
    })

    // Phím tắt Alt+Z để bật/tắt word wrap
    editor.addCommand(monaco.KeyMod.Alt | monaco.KeyCode.KeyZ, () => {
      setWordWrap((prev) => !prev)
    })

    // Focus editor khi mở
    editor.focus()
  }

  // Lắng nghe phím tắt toàn cục trong dialog
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        handleSaveRef.current?.()
      }
      if (e.altKey && e.shiftKey && (e.key === 'F' || e.key === 'f')) {
        e.preventDefault()
        void handleFormat()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleFormat])

  const error = save.error ?? remove.error

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) void close()
      }}
    >
      <DialogContent
        showCloseButton={false}
        className={
          isFullscreen
            ? 'fixed left-0 top-0 translate-x-0 translate-y-0 w-screen h-screen max-w-none max-h-none rounded-none border-0 p-0 flex flex-col gap-0 shadow-none bg-background text-foreground z-50 duration-150'
            : 'fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[95vw] max-w-6xl h-[90vh] max-h-[90vh] rounded-xl border border-border p-0 flex flex-col gap-0 shadow-2xl bg-background text-foreground z-50 duration-150 overflow-hidden'
        }
      >
        <DialogTitle className="sr-only">
          {asset ? t('codeEditor.titleEdit', { kind }) : t('codeEditor.titleCreate', { kind })}
        </DialogTitle>
        <DialogDescription className="sr-only">{t('codeEditor.description')}</DialogDescription>

        {/* Thanh tiêu đề & thanh công cụ phong cách VS Code */}
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-card/80 px-3 py-1.5 backdrop-blur-xs select-none">
          {/* Bên trái: Icon, File name input, loại mã, trạng thái lưu */}
          <div className="flex items-center gap-2 overflow-hidden">
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-warning-foreground shadow-xs ${
                kind === 'HTML' ? 'bg-warning' : 'bg-warning/80'
              }`}
            >
              {kind === 'HTML' ? <Code2 size={16} /> : <FileCode2 size={16} />}
            </div>

            <div className="flex items-center gap-1.5">
              <Input
                id="code-file-name"
                label={t('codeEditor.fileName')}
                // The visible label is hidden on small screens.
                aria-label={t('codeEditor.fileName')}
                labelPlacement="left"
                labelClassName="hidden sm:inline"
                value={name}
                maxLength={150}
                onChange={(e) => setName(e.target.value)}
                disabled={!canEdit || pending}
                className="h-8 w-44 sm:w-60 md:w-72 font-mono text-xs font-medium"
                placeholder={kind === 'HTML' ? 'widget.html' : 'handler.js'}
              />
              <Badge variant="outline" size="sm" className="hidden sm:inline-flex text-2xs font-mono uppercase">
                {kind === 'HTML' ? 'HTML / CSS' : 'JavaScript'}
              </Badge>
              {dirty ? (
                <Badge variant="warning" size="sm" className="gap-1 text-2xs">
                  <span className="h-1.5 w-1.5 rounded-full bg-warning animate-pulse" />
                  <span className="hidden sm:inline">{t('codeEditor.unsavedBadge')}</span>
                </Badge>
              ) : (
                <Badge variant="active" size="sm" className="gap-1 text-2xs">
                  <span className="h-1.5 w-1.5 rounded-full bg-success" />
                  <span className="hidden sm:inline">{t('codeEditor.savedBadge')}</span>
                </Badge>
              )}
              {baseRevision !== undefined && (
                <span className="hidden md:inline text-2xs text-muted-foreground font-mono">r{baseRevision}</span>
              )}
            </div>
          </div>

          {/* Bên phải: Nút Định dạng (VS Code), Toggle Wrap, Minimap, Theme, Fullscreen, Close */}
          <div className="flex items-center gap-1.5">
            {/* Nhóm thao tác mã */}
            <div className="flex items-center gap-1">
              {/* Nút Định dạng mã chuẩn IDE */}
              <SimpleTooltip content={t('codeEditor.formatTitle')}>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleFormat}
                  className="h-8 gap-1.5 px-2.5 text-xs font-medium border-border/80 hover:bg-accent hover:text-accent-foreground"
                  aria-label={t('codeEditor.formatTitle')}
                >
                  <AlignLeft size={14} className="text-muted-foreground" />
                  <span className="hidden sm:inline">{t('codeEditor.format')}</span>
                </Button>
              </SimpleTooltip>

              {/* Chạy thử script (nếu là SCRIPT) */}
              {kind === 'SCRIPT' && !inline && (
                <Toggle
                  variant="outline"
                  size="sm"
                  pressed={showTestRun}
                  onPressedChange={setShowTestRun}
                  className="h-8 gap-1.5 px-2.5 text-xs font-medium data-[state=on]:border data-[state=on]:border-border data-[state=on]:bg-secondary data-[state=on]:text-secondary-foreground"
                >
                  <Play size={13} />
                  <span className="hidden sm:inline">{t('scripts.testRun.toggle')}</span>
                </Toggle>
              )}

              {/* Widget liên kết dropdown (nếu có) */}
              {Boolean(asset?.usages.length) && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-8 gap-1 px-2 text-xs">
                      <Layers size={13} />
                      <span>{t('codeEditor.usageCount', { count: asset!.usages.length })}</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64 max-h-60 overflow-y-auto">
                    <DropdownMenuLabel className="text-xs">
                      {t('codeEditor.linkedWidgets', { count: asset!.usages.length })}
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {asset!.usages.map((u, index) => (
                      <DropdownMenuItem
                        key={`${u.widgetId ?? u.handlerId ?? ''}:${u.event ?? ''}:${index}`}
                        className="text-xs flex flex-col items-start gap-0.5"
                      >
                        <span className="font-medium text-foreground">{usageLabel(u, t)}</span>
                        <span className="text-3xs text-muted-foreground">
                          {u.screenName
                            ? t('codeEditor.usageScreen', { name: u.screenName })
                            : t('scripts.usage.startup')}
                          {u.event ? ` · ${t(`scripts.events.${u.event}`, u.event)}` : ''}
                        </span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            {/* Đường phân cách giữa Thao tác mã & Hiển thị */}
            <Separator orientation="vertical" className="mx-0.5 h-4 bg-border/70" />

            {/* Nhóm tùy chọn hiển thị trình soạn thảo */}
            <div className="flex items-center gap-1">
              {/* Toggle Tự động xuống dòng (Word Wrap) */}
              <SimpleTooltip content={wordWrap ? t('codeEditor.wordWrapOff') : t('codeEditor.wordWrapOn')}>
                <Toggle
                  size="sm"
                  pressed={wordWrap}
                  onPressedChange={setWordWrap}
                  aria-label={wordWrap ? t('codeEditor.wordWrapOff') : t('codeEditor.wordWrapOn')}
                  className="h-8 gap-1.5 px-2 text-xs font-normal data-[state=on]:border data-[state=on]:border-border data-[state=on]:bg-secondary data-[state=on]:text-secondary-foreground"
                >
                  <WrapText size={14} className={wordWrap ? 'text-primary' : 'text-muted-foreground'} />
                  <span className="hidden md:inline">{t('codeEditor.wordWrapShort')}</span>
                </Toggle>
              </SimpleTooltip>

              {/* Toggle Minimap */}
              <SimpleTooltip content={showMinimap ? t('codeEditor.minimapHide') : t('codeEditor.minimapShow')}>
                <Toggle
                  size="sm"
                  pressed={showMinimap}
                  onPressedChange={setShowMinimap}
                  aria-label={showMinimap ? t('codeEditor.minimapHide') : t('codeEditor.minimapShow')}
                  className="h-8 gap-1.5 px-2 text-xs font-normal data-[state=on]:border data-[state=on]:border-border data-[state=on]:bg-secondary data-[state=on]:text-secondary-foreground"
                >
                  <PanelRight size={14} className={showMinimap ? 'text-primary' : 'text-muted-foreground'} />
                  <span className="hidden lg:inline">{t('codeEditor.minimapShort')}</span>
                </Toggle>
              </SimpleTooltip>

              {/* Toggle Dark/Light Theme */}
              <SimpleTooltip
                content={editorTheme === 'vs-dark' ? t('codeEditor.themeLight') : t('codeEditor.themeDark')}
              >
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setEditorTheme(editorTheme === 'vs-dark' ? 'light' : 'vs-dark')}
                  aria-label={editorTheme === 'vs-dark' ? t('codeEditor.themeLight') : t('codeEditor.themeDark')}
                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                >
                  {editorTheme === 'vs-dark' ? <Sun size={14} /> : <Moon size={14} />}
                </Button>
              </SimpleTooltip>
            </div>

            {/* Đường phân cách giữa Hiển thị & Cửa sổ */}
            <Separator orientation="vertical" className="mx-0.5 h-4 bg-border/70" />

            {/* Nhóm Hỗ trợ & Cửa sổ */}
            <div className="flex items-center gap-0.5">
              {/* Toggle Trợ giúp / Hướng dẫn API */}
              <SimpleTooltip content={t('codeEditor.help')}>
                <Toggle
                  size="sm"
                  pressed={showHelp}
                  onPressedChange={setShowHelp}
                  aria-label={t('codeEditor.help')}
                  className="h-8 w-8 px-0 text-muted-foreground hover:text-foreground data-[state=on]:border data-[state=on]:border-border data-[state=on]:bg-secondary data-[state=on]:text-secondary-foreground"
                >
                  <HelpCircle size={15} />
                </Toggle>
              </SimpleTooltip>

              {/* Toggle Toàn màn hình / Thu nhỏ modal */}
              <SimpleTooltip content={isFullscreen ? t('codeEditor.exitFullscreen') : t('codeEditor.fullscreen')}>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setIsFullscreen(!isFullscreen)}
                  aria-label={isFullscreen ? t('codeEditor.exitFullscreen') : t('codeEditor.fullscreen')}
                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                >
                  {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                </Button>
              </SimpleTooltip>

              {/* Đóng */}
              <SimpleTooltip content={t('codeEditor.closeHint')}>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => void close()}
                  aria-label={t('common.close')}
                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                >
                  <X size={16} />
                </Button>
              </SimpleTooltip>
            </div>
          </div>
        </header>

        {/* Thanh gợi ý API / Cú pháp (mở rộng khi click Help) */}
        {showHelp && (
          <aside
            aria-label={t('codeEditor.helpAria')}
            className="border-b border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground"
          >
            <div className="flex items-start gap-2">
              <Info size={16} className="text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                {(kind === 'HTML'
                  ? (['codeEditor.helpHtml.binding', 'codeEditor.helpHtml.style'] as const)
                  : ([
                      'codeEditor.helpScript.signature',
                      'codeEditor.helpScript.api',
                      'codeEditor.helpScript.widgets',
                      'codeEditor.helpScript.live',
                    ] as const)
                ).map((key) => (
                  <p key={key}>
                    <Trans
                      i18nKey={key}
                      shouldUnescape
                      components={{
                        strong: <strong />,
                        code: <code className={CODE_CLASS_NAME} />,
                        api: <code className={INLINE_CODE_CLASS_NAME} />,
                      }}
                    />
                  </p>
                ))}
              </div>
            </div>
          </aside>
        )}

        {/* Khung soạn thảo Monaco Editor (Chiếm toàn bộ không gian còn lại) */}
        <div
          className="relative flex-1 min-h-0 w-full overflow-hidden"
          style={{ backgroundColor: MONACO_SURFACES[editorTheme].background }}
        >
          <Suspense
            fallback={
              <textarea
                aria-label={t('codeEditor.loadingEditor')}
                value={source}
                onChange={(e) => setSource(e.target.value)}
                readOnly={!canEdit || pending}
                spellCheck={false}
                autoFocus
                wrap={wordWrap ? 'soft' : 'off'}
                className="h-full w-full resize-none border-0 px-4 py-3 font-mono text-sm leading-[19px] outline-none"
                style={{
                  backgroundColor: MONACO_SURFACES[editorTheme].background,
                  color: MONACO_SURFACES[editorTheme].foreground,
                  tabSize: 2,
                }}
              />
            }
          >
            <Editor
              height="100%"
              width="100%"
              language={kind === 'HTML' ? 'html' : 'javascript'}
              value={source}
              theme={editorTheme}
              onChange={(val) => setSource(val ?? '')}
              onMount={handleEditorDidMount}
              loading={
                <div className="flex h-full w-full items-center justify-center gap-2 bg-background text-sm text-muted-foreground">
                  <Spinner size={18} className="size-[18px] text-primary" />
                  <span>{t('codeEditor.loadingEditor')}</span>
                </div>
              }
              options={{
                minimap: { enabled: showMinimap },
                lineNumbers: 'on',
                wordWrap: wordWrap ? 'on' : 'off',
                fontSize: 14,
                fontFamily: MONACO_FONT_FAMILY,
                tabSize: 2,
                automaticLayout: true,
                scrollBeyondLastLine: false,
                formatOnPaste: true,
                formatOnType: true,
                suggestOnTriggerCharacters: true,
                // Tag names are typed inside strings (`fine.readTag('…')`).
                quickSuggestions: { other: true, comments: false, strings: kind === 'HTML' },
                folding: true,
                renderWhitespace: 'selection',
                bracketPairColorization: { enabled: true },
                smoothScrolling: true,
                cursorBlinking: 'smooth',
                cursorSmoothCaretAnimation: 'on',
                readOnly: !canEdit || pending,
                contextmenu: true,
              }}
            />
          </Suspense>
        </div>

        {showTestRun && kind === 'SCRIPT' && (
          <ScriptTestRunPanel
            asset={{ id: asset?.id ?? 'unsaved-script', name: name.trim() || 'script.js', kind: 'SCRIPT', source }}
            scripts={(projectCode.data ?? []).filter((item) => item.kind === 'SCRIPT')}
          />
        )}

        {/* Thanh trạng thái phong cách VS Code (Status Bar) */}
        <div
          className={`flex h-6 shrink-0 items-center justify-between border-t px-3 text-2xs select-none ${
            editorTheme === 'vs-dark'
              ? 'border-border/40 text-muted-foreground'
              : 'border-border bg-muted text-foreground/80'
          }`}
          style={{ backgroundColor: MONACO_SURFACES[editorTheme].statusBar }}
        >
          <div className="flex items-center gap-3">
            <span>{t('codeEditor.status.position', { line: cursorPos.line, column: cursorPos.col })}</span>
            {selectionCount > 0 && <span>{t('codeEditor.status.selection', { count: selectionCount })}</span>}
            <span className="hidden sm:inline">{t('codeEditor.status.spaces', { size: 2 })}</span>
            <span className="hidden sm:inline">UTF-8</span>
            <span className="font-semibold text-info">{kind === 'HTML' ? 'HTML' : 'JavaScript'}</span>
          </div>
          <div className="flex items-center gap-3 text-3xs opacity-80">
            <span className="hidden md:inline">{t('codeEditor.shortcuts.save')}</span>
            <span className="hidden md:inline">{t('codeEditor.shortcuts.format')}</span>
            <span className="hidden md:inline">{t('codeEditor.shortcuts.wordWrap')}</span>
            <span className="hidden lg:inline">{t('codeEditor.shortcuts.commandPalette')}</span>
          </div>
        </div>

        {/* Thanh hành động chân trang (Footer Bar) */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-4 py-2.5 select-none">
          {/* Cảnh báo / Trạng thái */}
          <div className="flex flex-1 items-center gap-2 overflow-hidden text-xs">
            {error && (
              <p role="alert" className="flex items-center gap-1.5 font-medium text-destructive truncate">
                <AlertTriangle size={14} className="shrink-0" />
                {error.message}
              </p>
            )}
            {syntaxError && !error && (
              <p role="alert" className="flex items-center gap-1.5 font-medium text-destructive truncate">
                <AlertTriangle size={14} className="shrink-0" />
                {t('scripts.actions.syntaxError', { line: syntaxError.line, message: syntaxError.message })}
              </p>
            )}
            {confirmDelete && !error && (
              <p role="alert" className="flex items-center gap-1.5 font-medium text-destructive truncate">
                <AlertTriangle size={14} className="shrink-0" />
                {t('codeEditor.confirmDeleteMessage')}
              </p>
            )}
            {!error && !syntaxError && !confirmDelete && (
              <span className="text-muted-foreground hidden sm:inline">
                {dirty ? t('codeEditor.dirtyStatus') : t('codeEditor.cleanStatus')}
              </span>
            )}
          </div>

          {/* Các nút hành động chính */}
          <div className="flex items-center gap-2">
            {asset && canEdit && (
              <SimpleTooltip content={t('codeEditor.deleteTitle')}>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={pending}
                  onClick={async () => {
                    if (!confirmDelete) {
                      setConfirmDelete(true)
                      return
                    }
                    let force = false
                    if (asset.usages.length) {
                      force = await confirmDialog({
                        title: t('scripts.delete.inUseTitle'),
                        message: t('scripts.delete.inUseMessage', {
                          list: asset.usages.map((usage) => usageLabel(usage, t)).join('; '),
                        }),
                        confirmLabel: t('scripts.delete.deleteAnyway'),
                        destructive: true,
                      })
                      if (!force) return
                    }
                    try {
                      await remove.mutateAsync({ id: asset.id, force })
                      toast.success(t('codeEditor.toast.deleted'))
                      onClose()
                    } catch (deleteError) {
                      // Other scripts import it: ask again, then delete anyway.
                      if (
                        deleteError instanceof ApiError &&
                        deleteError.code === 'SCRIPT_IN_USE' &&
                        (await confirmDialog({
                          title: t('scripts.delete.inUseTitle'),
                          message: t('scripts.delete.importedMessage', {
                            list: ((deleteError.data.importedBy as string[] | undefined) ?? []).join('; '),
                          }),
                          confirmLabel: t('scripts.delete.deleteAnyway'),
                          destructive: true,
                        }))
                      ) {
                        remove.reset()
                        await remove.mutateAsync({ id: asset.id, force: true })
                        toast.success(t('codeEditor.toast.deleted'))
                        onClose()
                      }
                    }
                  }}
                >
                  <Trash2 size={14} />
                  <span>{confirmDelete ? t('codeEditor.confirmDelete') : t('codeEditor.delete')}</span>
                </Button>
              </SimpleTooltip>
            )}

            <Button variant="outline" size="sm" disabled={pending} onClick={() => void close()}>
              {t('common.close')}
            </Button>

            {canEdit && (
              <Button
                size="sm"
                disabled={pending || !name.trim() || !dirty}
                onClick={() => void persist()}
                className="gap-1.5 font-medium"
              >
                <Save size={14} />
                <span>{pending ? t('common.saving') : t('codeEditor.save')}</span>
              </Button>
            )}
          </div>
        </footer>
      </DialogContent>
    </Dialog>
  )
}
