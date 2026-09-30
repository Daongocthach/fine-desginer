import { useState, useRef, useEffect, useCallback } from 'react'
import Editor, { type OnMount } from '@monaco-editor/react'
import type * as MonacoType from 'monaco-editor'
import {
  Code2,
  FileCode2,
  Sparkles,
  Maximize2,
  Minimize2,
  Sun,
  Moon,
  WrapText,
  Map,
  Save,
  Trash2,
  X,
  Layers,
  HelpCircle,
  AlertTriangle,
  Info,
  Loader2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { toast } from '@/components/ui/sonner'
import { useTheme } from '@/hooks/use-theme'
import { useCodeMutations } from './use-project-code'
import type { CodeAsset } from './code.types'
import './monaco-setup'

export default function CodeEditorDialog({
  projectId,
  asset,
  kind,
  onClose,
  canEdit = true,
}: {
  projectId: string
  asset?: CodeAsset
  kind: CodeAsset['kind']
  onClose: () => void
  canEdit?: boolean
}) {
  const { resolvedTheme } = useTheme()
  const [isFullscreen, setIsFullscreen] = useState(true)
  const [editorTheme, setEditorTheme] = useState<'vs-dark' | 'light'>(resolvedTheme === 'dark' ? 'vs-dark' : 'light')
  const [wordWrap, setWordWrap] = useState(true)
  const [showMinimap, setShowMinimap] = useState(true)
  const [showHelp, setShowHelp] = useState(false)

  const [baseRevision] = useState(asset?.revision)
  const [name, setName] = useState(asset?.name ?? (kind === 'HTML' ? 'card.html' : 'actions.js'))
  const [source, setSource] = useState(
    asset?.source ??
      (kind === 'HTML'
        ? '<style>\n  .card {\n    margin: 0;\n    font-family: system-ui, sans-serif;\n    padding: 16px;\n    border-radius: 8px;\n    background: rgba(255, 255, 255, 0.05);\n    border: 1px solid rgba(255, 255, 255, 0.1);\n  }\n  .title {\n    font-size: 16px;\n    font-weight: 600;\n    margin: 0 0 8px 0;\n  }\n  .val {\n    font-size: 24px;\n    font-weight: bold;\n    color: #38bdf8;\n  }\n</style>\n\n<div class="card">\n  <div class="title">SCADA Widget</div>\n  <div class="val" data-value="value">Chưa có dữ liệu</div>\n</div>\n'
        : '/**\n * Hàm thực thi cho SCADA Widget\n * @param {ScadaContext} ctx\n */\nexport function main(ctx) {\n  const eventType = ctx.event?.type || "unknown";\n  ctx.setText("Đã kích hoạt sự kiện: " + eventType);\n}\n'),
  )

  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 })
  const [selectionCount, setSelectionCount] = useState(0)

  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmSave, setConfirmSave] = useState(false)

  const editorRef = useRef<MonacoType.editor.IStandaloneCodeEditor | null>(null)
  const monacoRef = useRef<typeof MonacoType | null>(null)
  const handleSaveRef = useRef<() => void>(undefined)

  const { save, remove } = useCodeMutations(projectId)
  const pending = save.isPending || remove.isPending
  const dirty = name !== (asset?.name ?? '') || source !== (asset?.source ?? '')

  function close() {
    if (!pending && (!dirty || window.confirm('Bỏ các thay đổi code chưa lưu?'))) {
      onClose()
    }
  }

  const persist = useCallback(async () => {
    if (!name.trim()) {
      toast.error('Vui lòng nhập tên file code.')
      return
    }
    try {
      await save.mutateAsync({
        id: asset?.id,
        revision: baseRevision,
        kind,
        name: name.trim(),
        source,
      })
      toast.success(asset ? 'Đã lưu thay đổi code thành công!' : 'Đã tạo file code thành công!')
      onClose()
    } catch {
      /* Mutation error is displayed in UI */
    }
  }, [asset, baseRevision, kind, name, onClose, save, source])

  const handleSave = useCallback(() => {
    if (!canEdit || pending || !dirty || !name.trim()) return
    if (asset?.usages.length && !confirmSave) {
      setConfirmSave(true)
      return
    }
    void persist()
  }, [canEdit, pending, dirty, name, asset?.usages.length, confirmSave, persist])

  useEffect(() => {
    handleSaveRef.current = handleSave
  }, [handleSave])

  const handleFormat = async () => {
    if (!editorRef.current) return
    try {
      const action = editorRef.current.getAction('editor.action.formatDocument')
      if (action) {
        await action.run()
        toast.success('Đã định dạng mã (Format Document)')
      } else {
        toast.info('Trình soạn thảo chưa hỗ trợ format định dạng này.')
      }
    } catch (err) {
      console.warn('Format error:', err)
      toast.error('Không thể tự động định dạng mã.')
    }
  }

  const handleEditorDidMount: OnMount = (editor, monaco) => {
    editorRef.current = editor
    monacoRef.current = monaco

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
  }, [])

  const error = save.error ?? remove.error

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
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
          {asset ? 'Quản lý code' : 'Tạo code'} · {kind}
        </DialogTitle>
        <DialogDescription className="sr-only">
          Trình chỉnh sửa code toàn màn hình với các tính năng VS Code
        </DialogDescription>

        {/* Thanh tiêu đề & thanh công cụ phong cách VS Code */}
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-card/80 px-3 py-1.5 backdrop-blur-xs select-none">
          {/* Bên trái: Icon, File name input, loại mã, trạng thái lưu */}
          <div className="flex items-center gap-2 overflow-hidden">
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white shadow-xs ${
                kind === 'HTML' ? 'bg-orange-600' : 'bg-amber-500'
              }`}
            >
              {kind === 'HTML' ? <Code2 size={16} /> : <FileCode2 size={16} />}
            </div>

            <div className="flex items-center gap-1.5">
              <Input
                id="code-file-name"
                label="Tên file"
                labelPlacement="left"
                labelClassName="hidden sm:inline"
                aria-label="Tên file"
                value={name}
                maxLength={150}
                onChange={(e) => setName(e.target.value)}
                disabled={!canEdit || pending}
                className="h-8 w-44 sm:w-60 md:w-72 font-mono text-xs font-medium focus-visible:ring-1"
                placeholder={kind === 'HTML' ? 'widget.html' : 'handler.js'}
              />
              <Badge variant="outline" size="sm" className="hidden sm:inline-flex text-[11px] font-mono uppercase">
                {kind === 'HTML' ? 'HTML / CSS' : 'JavaScript'}
              </Badge>
              {dirty ? (
                <Badge variant="warning" size="sm" className="gap-1 text-[11px]">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                  <span className="hidden sm:inline">Chưa lưu</span>
                </Badge>
              ) : (
                <Badge variant="active" size="sm" className="gap-1 text-[11px]">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span className="hidden sm:inline">Đã lưu</span>
                </Badge>
              )}
              {baseRevision !== undefined && (
                <span className="hidden md:inline text-[11px] text-muted-foreground font-mono">r{baseRevision}</span>
              )}
            </div>
          </div>

          {/* Bên phải: Nút Định dạng (VS Code), Toggle Wrap, Minimap, Theme, Fullscreen, Close */}
          <div className="flex items-center gap-1">
            {/* Nút Định dạng mã - Trọng tâm yêu cầu người dùng */}
            <Button
              variant="outline"
              size="sm"
              onClick={handleFormat}
              className="h-8 gap-1.5 text-xs font-medium hover:border-primary/50 hover:bg-primary/5"
              title="Định dạng mã theo chuẩn VS Code (Shift + Alt + F)"
            >
              <Sparkles size={14} className="text-amber-500" />
              <span className="hidden sm:inline">Định dạng mã</span>
              <kbd className="hidden lg:inline-block rounded border border-border/80 bg-muted px-1.5 py-0.2 text-[10px] text-muted-foreground font-mono">
                Shift+Alt+F
              </kbd>
            </Button>

            {/* Toggle Tự động xuống dòng (Word Wrap) */}
            <Button
              variant={wordWrap ? 'secondary' : 'ghost'}
              size="icon-sm"
              onClick={() => setWordWrap(!wordWrap)}
              title={wordWrap ? 'Tắt tự động xuống dòng (Alt+Z)' : 'Bật tự động xuống dòng (Alt+Z)'}
            >
              <WrapText size={15} />
            </Button>

            {/* Toggle Minimap */}
            <Button
              variant={showMinimap ? 'secondary' : 'ghost'}
              size="icon-sm"
              onClick={() => setShowMinimap(!showMinimap)}
              title={showMinimap ? 'Ẩn bản đồ thu nhỏ (Minimap)' : 'Hiện bản đồ thu nhỏ (Minimap)'}
            >
              <Map size={15} />
            </Button>

            {/* Toggle Dark/Light Theme */}
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setEditorTheme(editorTheme === 'vs-dark' ? 'light' : 'vs-dark')}
              title={editorTheme === 'vs-dark' ? 'Giao diện VS Code Sáng' : 'Giao diện VS Code Tối'}
            >
              {editorTheme === 'vs-dark' ? <Sun size={15} /> : <Moon size={15} />}
            </Button>

            {/* Widget liên kết dropdown (nếu có) */}
            {Boolean(asset?.usages.length) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 gap-1 text-xs">
                    <Layers size={13} />
                    <span>{asset!.usages.length} widget</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64 max-h-60 overflow-y-auto">
                  <DropdownMenuLabel className="text-xs">
                    Widget đang liên kết ({asset!.usages.length})
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {asset!.usages.map((u) => (
                    <DropdownMenuItem key={u.widgetId} className="text-xs flex flex-col items-start gap-0.5">
                      <span className="font-medium text-foreground">{u.widgetName}</span>
                      <span className="text-[10px] text-muted-foreground">Màn hình: {u.screenName}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {/* Toggle Trợ giúp / Hướng dẫn API */}
            <Button
              variant={showHelp ? 'secondary' : 'ghost'}
              size="icon-sm"
              onClick={() => setShowHelp(!showHelp)}
              title="Hướng dẫn API & Cách dùng"
            >
              <HelpCircle size={15} />
            </Button>

            {/* Toggle Toàn màn hình / Thu nhỏ modal */}
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setIsFullscreen(!isFullscreen)}
              title={isFullscreen ? 'Thu nhỏ cửa sổ' : 'Toàn màn hình'}
            >
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </Button>

            {/* Đóng */}
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={close}
              title="Đóng (Esc)"
              className="text-muted-foreground hover:text-foreground"
            >
              <X size={16} />
            </Button>
          </div>
        </header>

        {/* Thanh gợi ý API / Cú pháp (mở rộng khi click Help) */}
        {showHelp && (
          <aside
            aria-label="Hướng dẫn API và cú pháp"
            className="border-b border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground"
          >
            {kind === 'HTML' ? (
              <div className="flex items-start gap-2">
                <Info size={16} className="text-primary shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p>
                    <strong>Hiển thị thuộc tính dữ liệu:</strong> Thêm thuộc tính{' '}
                    <code className="rounded bg-muted px-1.5 py-0.5 text-foreground font-mono">
                      data-value="tên_binding"
                    </code>{' '}
                    để tự động đồng bộ giá trị đo SCADA.
                  </p>
                  <p>
                    <strong>Định dạng kiểu dáng (CSS):</strong> Đặt bên trong thẻ{' '}
                    <code className="rounded bg-muted px-1.5 py-0.5 text-foreground font-mono">
                      &lt;style&gt; ... &lt;/style&gt;
                    </code>
                    . JavaScript được cấu hình riêng trong mục Script của widget.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2">
                <Info size={16} className="text-primary shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p>
                    <strong>Cấu trúc hàm:</strong> Khai báo{' '}
                    <code className="rounded bg-muted px-1.5 py-0.5 text-foreground font-mono">
                      export function tenHam(ctx)
                    </code>{' '}
                    hoặc{' '}
                    <code className="rounded bg-muted px-1.5 py-0.5 text-foreground font-mono">
                      export async function tenHam(ctx)
                    </code>
                    .
                  </p>
                  <p>
                    <strong>API có sẵn qua ctx:</strong>{' '}
                    <code className="rounded bg-muted px-1 text-foreground font-mono">ctx.values</code> (dữ liệu tag
                    &amp; input), <code className="rounded bg-muted px-1 text-foreground font-mono">ctx.event</code>{' '}
                    (loại sự kiện),{' '}
                    <code className="rounded bg-muted px-1 text-foreground font-mono">ctx.setText(chuỗi)</code> (cập
                    nhật nội dung),{' '}
                    <code className="rounded bg-muted px-1 text-foreground font-mono">ctx.navigate(screenId)</code>{' '}
                    (chuyển trang).
                  </p>
                </div>
              </div>
            )}
          </aside>
        )}

        {/* Khung soạn thảo Monaco Editor (Chiếm toàn bộ không gian còn lại) */}
        <div className="relative flex-1 min-h-0 w-full overflow-hidden bg-[#1e1e1e]">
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
                <Loader2 size={18} className="animate-spin text-primary" />
                <span>Đang tải trình biên soạn mã...</span>
              </div>
            }
            options={{
              minimap: { enabled: showMinimap },
              lineNumbers: 'on',
              wordWrap: wordWrap ? 'on' : 'off',
              fontSize: 14,
              fontFamily: "Fira Code, Cascadia Code, Consolas, 'Courier New', monospace",
              tabSize: 2,
              automaticLayout: true,
              scrollBeyondLastLine: false,
              formatOnPaste: true,
              formatOnType: true,
              suggestOnTriggerCharacters: true,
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
        </div>

        {/* Thanh trạng thái phong cách VS Code (Status Bar) */}
        <div className="flex h-6 shrink-0 items-center justify-between border-t border-border/40 bg-slate-900 px-3 text-[11px] text-slate-300 dark:bg-[#181818] dark:text-slate-400 select-none">
          <div className="flex items-center gap-3">
            <span>
              Dòng {cursorPos.line}, Cột {cursorPos.col}
            </span>
            {selectionCount > 0 && <span>({selectionCount} ký tự đã chọn)</span>}
            <span className="hidden sm:inline">Dấu cách: 2</span>
            <span className="hidden sm:inline">UTF-8</span>
            <span className="font-semibold text-sky-400">{kind === 'HTML' ? 'HTML' : 'JavaScript'}</span>
          </div>
          <div className="flex items-center gap-3 text-[10px] text-slate-400">
            <span className="hidden md:inline">Ctrl+S: Lưu</span>
            <span className="hidden md:inline">Shift+Alt+F: Định dạng</span>
            <span className="hidden md:inline">Alt+Z: Xuống dòng</span>
            <span className="hidden lg:inline">F1: Bảng lệnh VS Code</span>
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
            {confirmSave && !error && (
              <p role="alert" className="flex items-center gap-1.5 font-medium text-amber-500 truncate">
                <AlertTriangle size={14} className="shrink-0" />
                File đang liên kết với {asset?.usages.length} widget. Bạn có chắc muốn lưu thay đổi?
              </p>
            )}
            {confirmDelete && !error && (
              <p role="alert" className="flex items-center gap-1.5 font-medium text-destructive truncate">
                <AlertTriangle size={14} className="shrink-0" />
                Xác nhận xóa vĩnh viễn file code này? Thao tác không thể hoàn tác.
              </p>
            )}
            {!error && !confirmSave && !confirmDelete && (
              <span className="text-muted-foreground hidden sm:inline">
                {dirty ? 'Có thay đổi chưa lưu.' : 'Tất cả thay đổi đã được lưu.'}
              </span>
            )}
          </div>

          {/* Các nút hành động chính */}
          <div className="flex items-center gap-2">
            {asset && canEdit && (
              <Button
                variant="destructive"
                size="sm"
                disabled={pending || Boolean(asset.usages.length)}
                title={asset.usages.length ? 'Không thể xóa khi còn widget đang sử dụng' : 'Xóa vĩnh viễn file code'}
                onClick={async () => {
                  if (!confirmDelete) {
                    setConfirmDelete(true)
                    return
                  }
                  try {
                    await remove.mutateAsync(asset.id)
                    toast.success('Đã xóa file code!')
                    onClose()
                  } catch {
                    /* Shown above */
                  }
                }}
              >
                <Trash2 size={14} />
                <span>{confirmDelete ? 'Xác nhận xóa' : 'Xóa file'}</span>
              </Button>
            )}

            <Button variant="outline" size="sm" disabled={pending} onClick={close}>
              Đóng
            </Button>

            {canEdit && (
              <Button
                size="sm"
                disabled={pending || !name.trim() || !dirty}
                onClick={() => {
                  if (asset?.usages.length && !confirmSave) {
                    setConfirmSave(true)
                    return
                  }
                  void persist()
                }}
                className="gap-1.5 font-medium"
              >
                <Save size={14} />
                <span>{pending ? 'Đang lưu…' : confirmSave ? 'Xác nhận lưu' : 'Lưu code (Ctrl+S)'}</span>
              </Button>
            )}
          </div>
        </footer>
      </DialogContent>
    </Dialog>
  )
}
