import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { OnMount } from '@monaco-editor/react'
import type * as MonacoType from 'monaco-editor'
import { confirmDialog } from '@/common/components/feedback'
import { toast } from '@/common/components/ui/sonner'
import { selectResolvedTheme, useThemeStore } from '@/providers/theme'
import { ApiError } from '@/services/api'
import { useProjectTags } from '@/features/tags/hooks'
import { useDeleteCodeAsset, useProjectCode, useSaveCodeAsset } from './useProjectCode'
import type { CodeAsset, CodeUsage } from '../types'
import { parseScriptExports } from '../utils/script-exports'
import { INLINE_HTML_MAX_LENGTH, INLINE_HTML_NAME_MAX_LENGTH } from '../utils/inline-html.utils'
import {
  HTML_TAG_MARKER_OWNER,
  htmlTagMarkers,
  registerHtmlTagLanguageFeatures,
  setHtmlTagCatalog,
  type HtmlTagEditorTexts,
} from '../utils/html-tag-editor.utils'
import { starterSource, usageLabel, type InlineCodeValue } from '../utils/code-editor.utils'

const SYNTAX_MARKER_OWNER = 'fine-syntax'
const SAVE_MARKER_OWNER = 'fine-save'

export function useCodeEditor({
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
  inline?: InlineCodeValue
  onInlineSave?: (value: InlineCodeValue) => void
}) {
  const { t } = useTranslation()
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [editorTheme, setEditorTheme] = useState<'vs-dark' | 'light'>(resolvedTheme === 'dark' ? 'vs-dark' : 'light')
  const [wordWrap, setWordWrap] = useState(true)
  const [showMinimap, setShowMinimap] = useState(false)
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

  async function handleDelete() {
    if (!asset || !canEdit || pending) return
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
  }

  return {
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
  }
}
