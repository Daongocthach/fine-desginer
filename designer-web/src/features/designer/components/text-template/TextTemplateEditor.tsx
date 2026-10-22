import { Compartment, EditorSelection, EditorState } from '@codemirror/state'
import { EditorView, keymap, placeholder as placeholderExtension } from '@codemirror/view'
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import { getParsedTextTemplate, placeholderAt } from '@/features/widgets/utils/text-template'
import { useStableCallback } from '@/hooks/useStableCallback'
import { cn } from '@/utils/cn'
import {
  externalChange,
  GLOSSARY_KEY_ATTRIBUTE,
  glossaryTokensOutsidePlaceholders,
  minimalChange,
  setBoundAliases,
  setGlossaryKeys,
  textTemplateDecorations,
  textTemplateEditorTheme,
  TOKEN_ATTRIBUTE,
} from '../../utils/text-template-editor.utils'

export interface TextTemplateRange {
  from: number
  to: number
}

export interface TextTemplateEditorHandle {
  focus: () => void
  /** Whether the editor currently has keyboard focus. */
  hasFocus: () => boolean
  /** Last selection; `null` until the user placed the caret (then inserts go to the end). */
  getSelection: () => TextTemplateRange | null
  /** Moves the caret (after the document has been synced from `value`). */
  setSelection: (anchor: number, head?: number) => void
  /** Screen box of a source range, for anchoring popovers at a token. */
  rangeRect: (range: TextTemplateRange) => DOMRect | null
}

interface TextTemplateEditorProps {
  value: string
  /** Linked aliases and the label their token shows (`{label}`). */
  boundAliases: ReadonlyMap<string, string>
  /** Keys of the project glossary; `{t.key}` naming none of them is flagged. `null` while unknown. */
  glossaryKeys?: ReadonlySet<string> | null
  labelledBy: string
  describedBy?: string
  placeholder: string
  disabled?: boolean
  invalid?: boolean
  /** Every user edit (typing, paste, cut, drop) with the new source. */
  onChange: (source: string) => void
  /** Click on a placeholder or Alt+Enter inside one. */
  onTokenActivate: (placeholder: { alias?: string; from: number; to: number }) => void
  /** Click on a `{t.key}` glossary token or Alt+Enter inside one. */
  onGlossaryTokenActivate?: (key: string) => void
  onUndo: () => void
  onRedo: () => void
  onFocus?: () => void
}

/**
 * Plain-text editor of a text template (CodeMirror 6). Placeholders are styled
 * by decorations only; the source the user types is never rewritten. Undo and
 * redo go to the designer history; live tag values never reach this editor.
 */
export const TextTemplateEditor = forwardRef<TextTemplateEditorHandle, TextTemplateEditorProps>(
  function TextTemplateEditor(
    {
      value,
      boundAliases,
      glossaryKeys = null,
      labelledBy,
      describedBy,
      placeholder,
      disabled = false,
      invalid = false,
      onChange,
      onTokenActivate,
      onGlossaryTokenActivate,
      onUndo,
      onRedo,
      onFocus,
    },
    ref,
  ) {
    const hostRef = useRef<HTMLDivElement>(null)
    const viewRef = useRef<EditorView | null>(null)
    const editableRef = useRef(new Compartment())
    const userSelectedRef = useRef(false)
    const lastEmittedRef = useRef<string | null>(null)
    const emitChange = useStableCallback(onChange)
    const activate = useStableCallback(onTokenActivate)
    const activateGlossary = useStableCallback((key: string) => onGlossaryTokenActivate?.(key))
    const undo = useStableCallback(onUndo)
    const redo = useStableCallback(onRedo)
    const focusChanged = useStableCallback(() => onFocus?.())

    // The view is created once; props reach it through transactions below.
    useLayoutEffect(() => {
      const host = hostRef.current
      if (!host) return
      const activateAt = (view: EditorView, position: number) => {
        const term = glossaryTokensOutsidePlaceholders(view.state.doc.toString()).find(
          (token) => position > token.from && position < token.to,
        )
        if (term) {
          activateGlossary(term.key)
          return true
        }
        const found = placeholderAt(getParsedTextTemplate(view.state.doc.toString()), position)
        if (!found) return false
        activate({ alias: found.alias, from: found.from, to: found.to })
        return true
      }
      const view = new EditorView({
        parent: host,
        state: EditorState.create({
          doc: value,
          extensions: [
            EditorView.lineWrapping,
            editableRef.current.of(EditorView.editable.of(!disabled)),
            textTemplateEditorTheme,
            textTemplateDecorations(),
            placeholderExtension(placeholder),
            EditorView.contentAttributes.of({
              role: 'textbox',
              'aria-multiline': 'true',
              'aria-labelledby': labelledBy,
              ...(describedBy ? { 'aria-describedby': describedBy } : {}),
              spellcheck: 'false',
            }),
            keymap.of([
              { key: 'Mod-z', run: () => (undo(), true), preventDefault: true },
              { key: 'Mod-y', run: () => (redo(), true), preventDefault: true },
              { key: 'Mod-Shift-z', run: () => (redo(), true), preventDefault: true },
              {
                key: 'Alt-Enter',
                run: (target) => !target.composing && activateAt(target, target.state.selection.main.head),
              },
            ]),
            EditorView.domEventHandlers({
              // The browser's own contenteditable undo would bypass the designer history.
              beforeinput: (event) => {
                if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') {
                  event.preventDefault()
                  if (event.inputType === 'historyUndo') undo()
                  else redo()
                  return true
                }
                return false
              },
              click: (event, target) => {
                const term = (event.target as HTMLElement | null)?.closest?.(`[${GLOSSARY_KEY_ATTRIBUTE}]`)
                const termKey = term?.getAttribute(GLOSSARY_KEY_ATTRIBUTE)
                if (termKey && !target.composing && event.detail === 1 && target.state.selection.main.empty) {
                  activateGlossary(termKey)
                  return true
                }
                const token = (event.target as HTMLElement | null)?.closest?.(`[${TOKEN_ATTRIBUTE}]`)
                // Not while composing, selecting text or double-clicking a word.
                if (!token || target.composing || event.detail > 1 || !target.state.selection.main.empty) return false
                return activateAt(target, target.posAtDOM(token, 0) + 1)
              },
              focus: () => {
                focusChanged()
                return false
              },
            }),
            EditorView.updateListener.of((update) => {
              if (update.selectionSet && update.view.hasFocus) userSelectedRef.current = true
              if (!update.docChanged) return
              if (update.transactions.some((transaction) => transaction.annotation(externalChange))) return
              const source = update.state.doc.toString()
              lastEmittedRef.current = source
              emitChange(source)
            }),
          ],
        }),
      })
      viewRef.current = view
      return () => {
        view.destroy()
        viewRef.current = null
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps -- created once; later props are dispatched
    }, [])

    // Undo/redo and other panels change the source from outside: apply the
    // smallest change so the caret and selection stay where they were.
    useEffect(() => {
      const view = viewRef.current
      if (!view) return
      const current = view.state.doc.toString()
      if (current === value || value === lastEmittedRef.current) return
      lastEmittedRef.current = null
      view.dispatch({ changes: minimalChange(current, value), annotations: externalChange.of(true) })
    }, [value])

    useEffect(() => {
      viewRef.current?.dispatch({ effects: setBoundAliases.of(boundAliases) })
    }, [boundAliases])

    useEffect(() => {
      viewRef.current?.dispatch({ effects: setGlossaryKeys.of(glossaryKeys) })
    }, [glossaryKeys])

    // Read-only without recreating the view (keeps the selection).
    useEffect(() => {
      viewRef.current?.dispatch({
        effects: editableRef.current.reconfigure(EditorView.editable.of(!disabled)),
      })
    }, [disabled])

    useEffect(() => {
      viewRef.current?.contentDOM.setAttribute('aria-invalid', invalid ? 'true' : 'false')
    }, [invalid])

    useImperativeHandle(
      ref,
      () => ({
        focus: () => viewRef.current?.focus(),
        hasFocus: () => viewRef.current?.hasFocus ?? false,
        getSelection: () => {
          const view = viewRef.current
          if (!view || !userSelectedRef.current) return null
          const { from, to } = view.state.selection.main
          return { from, to }
        },
        setSelection: (anchor, head = anchor) => {
          const view = viewRef.current
          if (!view) return
          const length = view.state.doc.length
          userSelectedRef.current = true
          view.dispatch({
            selection: EditorSelection.single(Math.min(anchor, length), Math.min(head, length)),
            scrollIntoView: true,
          })
        },
        rangeRect: ({ from, to }) => {
          const view = viewRef.current
          if (!view) return null
          try {
            const start = view.coordsAtPos(from, 1)
            const end = view.coordsAtPos(to, -1) ?? start
            if (!start || !end) return null
            const left = Math.min(start.left, end.left)
            const top = Math.min(start.top, end.top)
            return new DOMRect(left, top, Math.max(1, Math.max(start.right, end.right) - left), end.bottom - top)
          } catch {
            // No layout (hidden panel): the caller falls back to the editor box.
            return null
          }
        },
      }),
      [],
    )

    return (
      <div
        ref={hostRef}
        className={cn(
          'min-w-0 rounded-md border border-input bg-field text-foreground transition-colors focus-within:border-primary',
          invalid && 'border-destructive/70',
          disabled && 'opacity-60',
        )}
      />
    )
  },
)
