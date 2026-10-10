import { Annotation, EditorState, StateEffect, StateField, type Extension, type Range } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view'
import { getParsedTextTemplate, TEXT_TEMPLATE_MAX_SOURCE_LENGTH } from '@/features/widgets/utils/text-template'
import { TAG_TOKEN_CLASS_NAME } from '../constants/inspector.constants'

/** Marks transactions that sync the document from outside (undo/redo, another panel). */
export const externalChange = Annotation.define<boolean>()

/**
 * Sets the aliases that are linked to a tag, with the text a linked token
 * shows (the tag name). Linked tokens read `{Tag0001}`; their syntax stays in
 * the source.
 */
export const setBoundAliases = StateEffect.define<ReadonlyMap<string, string>>()

const boundAliasesField = StateField.define<ReadonlyMap<string, string>>({
  create: () => new Map(),
  update: (value, transaction) => {
    for (const effect of transaction.effects) if (effect.is(setBoundAliases)) return effect.value
    return value
  },
})

/** Attribute that identifies placeholder marks in the editor DOM (clicks). */
export const TOKEN_ATTRIBUTE = 'data-template-token'
/** Attribute of the trailing `{ + }` insert token. */
export const INSERT_TOKEN_ATTRIBUTE = 'data-template-insert'

export const TOKEN_CLASS = {
  bound: TAG_TOKEN_CLASS_NAME,
  unbound:
    "cursor-pointer italic text-amber-700 dark:text-amber-300 rounded px-0.5 text-[11px] font-semibold underline decoration-amber-500 decoration-dashed underline-offset-2 after:ml-0.5 after:align-super after:text-[9px] after:font-bold after:content-['!'] hover:bg-amber-500/10 transition-colors",
  invalid:
    'cursor-pointer text-destructive bg-destructive/10 rounded px-1 py-0.5 font-medium underline decoration-destructive decoration-wavy underline-offset-2 hover:bg-destructive/20 transition-colors',
} as const

export type TokenState = keyof typeof TOKEN_CLASS

/** A linked placeholder shown as `{label}`; the editor treats it as one character for the caret. */
class BoundTokenWidget extends WidgetType {
  constructor(readonly label: string) {
    super()
  }
  eq(other: BoundTokenWidget) {
    return other.label === this.label
  }
  toDOM() {
    const element = document.createElement('span')
    element.className = TOKEN_CLASS.bound
    element.setAttribute(TOKEN_ATTRIBUTE, 'bound')
    element.textContent = `{${this.label}}`
    return element
  }
  // Clicks reach the editor's handlers, which open the token menu.
  ignoreEvent() {
    return false
  }
}

/** Trailing `{ + }`: inserts a variable at the caret (or at the end). */
class InsertTokenWidget extends WidgetType {
  eq() {
    return true
  }
  toDOM() {
    const element = document.createElement('span')
    element.className = `${TAG_TOKEN_CLASS_NAME} ml-1 select-none whitespace-nowrap`
    element.setAttribute(INSERT_TOKEN_ATTRIBUTE, 'true')
    element.setAttribute('aria-hidden', 'true')
    element.textContent = '{ + }'
    return element
  }
  ignoreEvent() {
    return false
  }
}

interface TokenDecorations {
  all: DecorationSet
  /** Linked tokens only: atomic for the caret and deletion. */
  atomic: DecorationSet
}

function buildDecorations(state: EditorState): TokenDecorations {
  const parsed = getParsedTextTemplate(state.doc.toString())
  const bound = state.field(boundAliasesField)
  const ranges: Range<Decoration>[] = []
  const atomic: Range<Decoration>[] = []
  for (const placeholder of parsed.placeholders) {
    if (placeholder.to <= placeholder.from) continue
    const tokenState: TokenState =
      placeholder.issues.length > 0 || !placeholder.alias
        ? 'invalid'
        : bound.has(placeholder.alias)
          ? 'bound'
          : 'unbound'
    if (tokenState === 'bound') {
      const range = Decoration.replace({
        widget: new BoundTokenWidget(bound.get(placeholder.alias!) || placeholder.alias!),
      }).range(placeholder.from, placeholder.to)
      ranges.push(range)
      atomic.push(range)
      continue
    }
    ranges.push(
      Decoration.mark({
        class: TOKEN_CLASS[tokenState],
        attributes: { [TOKEN_ATTRIBUTE]: tokenState },
      }).range(placeholder.from, placeholder.to),
    )
  }
  ranges.push(Decoration.widget({ widget: new InsertTokenWidget(), side: 1 }).range(state.doc.length))
  return { all: Decoration.set(ranges, true), atomic: Decoration.set(atomic, true) }
}

/** Placeholder styling from the shared (cached) parser; the document text is never changed. */
const tokenDecorations = StateField.define<TokenDecorations>({
  create: buildDecorations,
  update: (value, transaction) =>
    transaction.docChanged || transaction.effects.some((effect) => effect.is(setBoundAliases))
      ? buildDecorations(transaction.state)
      : value,
  provide: (field) => [
    EditorView.decorations.from(field, (value) => value.all),
    EditorView.atomicRanges.of((view) => view.state.field(field).atomic),
  ],
})

/** Typing or pasting past the API limit is refused; shrinking an over-long legacy text still works. */
const maxLength = EditorState.transactionFilter.of((transaction) =>
  transaction.docChanged &&
  !transaction.annotation(externalChange) &&
  transaction.newDoc.length > TEXT_TEMPLATE_MAX_SOURCE_LENGTH &&
  transaction.newDoc.length > transaction.startState.doc.length
    ? []
    : transaction,
)

export function textTemplateDecorations(): Extension {
  return [boundAliasesField, tokenDecorations, maxLength]
}

/** Smallest single change that turns `current` into `next`, so selections map instead of resetting. */
export function minimalChange(current: string, next: string): { from: number; to: number; insert: string } {
  let start = 0
  const max = Math.min(current.length, next.length)
  while (start < max && current.charCodeAt(start) === next.charCodeAt(start)) start += 1
  let endCurrent = current.length
  let endNext = next.length
  while (endCurrent > start && endNext > start && current.charCodeAt(endCurrent - 1) === next.charCodeAt(endNext - 1)) {
    endCurrent -= 1
    endNext -= 1
  }
  return { from: start, to: endCurrent, insert: next.slice(start, endNext) }
}

/** Editor look inside the inspector: form-field tokens, wrapping, no gutter. */
export const textTemplateEditorTheme = EditorView.theme({
  '&': { fontSize: '12px', backgroundColor: 'transparent' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'inherit', lineHeight: '1.5', maxHeight: '12rem', overflowY: 'auto' },
  '.cm-content': { padding: '6px 0', caretColor: 'currentColor', minHeight: '2.75rem' },
  '.cm-line': { padding: '0 10px' },
  '.cm-placeholder': { color: 'var(--muted-foreground)' },
})
