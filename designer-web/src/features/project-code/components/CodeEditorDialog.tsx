import { lazy, Suspense } from 'react'
import { Trans } from 'react-i18next'
import { Save, Trash2, AlertTriangle, Info } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import type { CodeAsset } from '../types'
import { ScriptTestRunPanel } from './ScriptTestRunPanel'
import { CodeEditorHeader } from './CodeEditorHeader'
import { useCodeEditor } from '../hooks/useCodeEditor'
import {
  MONACO_SURFACES,
  MONACO_FONT_FAMILY,
  CODE_CLASS_NAME,
  INLINE_CODE_CLASS_NAME,
  type InlineCodeValue,
} from '../utils/code-editor.utils'
import { loadMonacoEditor } from '../utils/code-editor-loader.utils'
export type { InlineCodeValue } from '../utils/code-editor.utils'

// Monaco loads on its own (preloaded once the browser is idle); until then the code is
// edited in a plain text area, so the dialog opens at once.
const Editor = lazy(loadMonacoEditor)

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
  const {
    t,
    isFullscreen,
    setIsFullscreen,
    editorTheme,
    setEditorTheme,
    wordWrap,
    setWordWrap,
    showMinimap,
    setShowMinimap,
    showHelp,
    setShowHelp,
    baseRevision,
    name,
    setName,
    source,
    setSource,
    cursorPos,
    selectionCount,
    confirmDelete,
    showTestRun,
    setShowTestRun,
    projectCode,
    pending,
    dirty,
    close,
    persist,
    handleFormat,
    handleEditorDidMount,
    syntaxError,
    error,
    handleDelete,
  } = useCodeEditor({ projectId, asset, kind, onClose, canEdit, inline, onInlineSave })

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

        <CodeEditorHeader
          name={name}
          onNameChange={setName}
          kind={kind}
          canEdit={canEdit}
          pending={pending}
          dirty={dirty}
          revision={baseRevision}
          usages={asset?.usages ?? []}
          showTestRun={showTestRun}
          onTestRunChange={setShowTestRun}
          canTest={kind === 'SCRIPT' && !inline}
          wordWrap={wordWrap}
          onWordWrapChange={setWordWrap}
          showMinimap={showMinimap}
          onMinimapChange={setShowMinimap}
          editorTheme={editorTheme}
          onThemeChange={setEditorTheme}
          showHelp={showHelp}
          onHelpChange={setShowHelp}
          isFullscreen={isFullscreen}
          onFullscreenChange={setIsFullscreen}
          onFormat={handleFormat}
          onClose={() => void close()}
        />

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
                fontSize: 13,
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
            projectId={projectId}
            asset={{ id: asset?.id ?? 'unsaved-script', name: name.trim() || 'script.js', kind: 'SCRIPT', source }}
            scripts={(projectCode.data ?? []).filter((item) => item.kind === 'SCRIPT')}
          />
        )}

        {/* Thanh trạng thái phong cách VS Code (Status Bar) */}
        <div
          className={`flex h-6 shrink-0 items-center justify-between border-t px-3 text-2xs select-none ${
            editorTheme === 'vs-dark'
              ? 'border-border/40 text-muted-foreground'
              : 'border-border bg-background text-muted-foreground'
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
                <Button variant="destructive" size="sm" disabled={pending} onClick={() => void handleDelete()}>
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
