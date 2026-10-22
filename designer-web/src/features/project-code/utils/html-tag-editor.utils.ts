import type * as MonacoType from 'monaco-editor'
import type { Tag } from '@/features/tags/types'
import { findHtmlTag, htmlTagCompletionContext, htmlTagLiterals } from './html-tag-refs.utils'

/** Texts of the HTML editor's tag help, translated by the caller. */
export interface HtmlTagEditorTexts {
  readTag: string
  subscribe: string
  writeTag: string
  tagMissing: (name: string) => string
  tagAmbiguous: (name: string) => string
  tagReadOnly: (name: string) => string
  dataType: string
  unit: string
  address: string
  access: string
}

/** Tags and texts of the open HTML editor; the providers below read them. */
let catalog: { tags: readonly Tag[]; texts: HtmlTagEditorTexts } | undefined
let registered = false

export const HTML_TAG_MARKER_OWNER = 'fine-tags'

/** Context the code before the cursor is read from (enough for a multi-line `subscribe` list). */
const LOOKBEHIND = 2000

export function setHtmlTagCatalog(next: { tags: readonly Tag[]; texts: HtmlTagEditorTexts } | undefined) {
  catalog = next
}

export function isWritableTag(tag: Tag): boolean {
  return !tag.access || ['WRITE', 'READ_WRITE'].includes(tag.access.trim().toUpperCase())
}

function tagDetail(tag: Tag): string {
  return [tag.dataType, tag.unit].filter(Boolean).join(' · ')
}

function tagDocumentation(tag: Tag, texts: HtmlTagEditorTexts): string {
  return [
    `**${tag.name}**`,
    '',
    `${texts.dataType}: \`${tag.dataType}\``,
    tag.unit ? `${texts.unit}: ${tag.unit}` : '',
    `${texts.address}: \`${tag.address}\``,
    tag.access ? `${texts.access}: \`${tag.access}\`` : '',
  ]
    .filter((line, index) => index < 2 || line)
    .join('  \n')
}

/**
 * Completions (methods of `fine`, tag names in `fine.*` calls and `data-tag`) and
 * hovers of tag names for the HTML language. Registered once; the open editor
 * provides the tags with `setHtmlTagCatalog`.
 */
export function registerHtmlTagLanguageFeatures(monaco: typeof MonacoType) {
  if (registered) return
  registered = true
  monaco.languages.registerCompletionItemProvider('html', {
    triggerCharacters: ['.', "'", '"', '`'],
    provideCompletionItems(model, position) {
      if (!catalog) return { suggestions: [] }
      const offset = model.getOffsetAt(position)
      const before = model.getValue().slice(Math.max(0, offset - LOOKBEHIND), offset)
      const context = htmlTagCompletionContext(before)
      if (!context) return { suggestions: [] }
      const range = new monaco.Range(
        position.lineNumber,
        position.column - context.prefix.length,
        position.lineNumber,
        position.column,
      )
      const { texts, tags } = catalog
      if (context.kind === 'method') {
        const methods: Array<[string, string, string]> = [
          ['readTag', "readTag('$1')", texts.readTag],
          ['subscribe', "subscribe(['$1'], (tags) => {\n\t$0\n})", texts.subscribe],
          ['writeTag', "writeTag('$1', $2)", texts.writeTag],
        ]
        return {
          suggestions: methods.map(([label, insertText, documentation]) => ({
            label,
            kind: monaco.languages.CompletionItemKind.Method,
            insertText,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            documentation,
            range,
          })),
        }
      }
      return {
        suggestions: tags
          .filter((tag) => !context.write || isWritableTag(tag))
          .map((tag) => ({
            label: tag.name,
            kind: monaco.languages.CompletionItemKind.Variable,
            detail: tagDetail(tag),
            documentation: { value: tagDocumentation(tag, texts) },
            insertText: tag.name,
            range,
          })),
      }
    },
  })
  monaco.languages.registerHoverProvider('html', {
    provideHover(model, position) {
      if (!catalog) return null
      const offset = model.getOffsetAt(position)
      const literal = htmlTagLiterals(model.getValue()).literals.find(
        (item) => item.start <= offset && offset <= item.end,
      )
      const tag = literal && findHtmlTag(literal.name.trim(), catalog.tags).tag
      if (!literal || !tag) return null
      const start = model.getPositionAt(literal.start)
      const end = model.getPositionAt(literal.end)
      return {
        range: new monaco.Range(start.lineNumber, start.column, end.lineNumber, end.column),
        contents: [{ value: tagDocumentation(tag, catalog.texts) }],
      }
    },
  })
}

/** Markers of the tag names of `model` that are not tags of the project (or not writable where written). */
export function htmlTagMarkers(
  monaco: typeof MonacoType,
  model: MonacoType.editor.ITextModel,
  tags: readonly Tag[],
  texts: HtmlTagEditorTexts,
): MonacoType.editor.IMarkerData[] {
  const markers: MonacoType.editor.IMarkerData[] = []
  for (const literal of htmlTagLiterals(model.getValue()).literals) {
    const name = literal.name.trim()
    if (!name) continue
    const { tag, status } = findHtmlTag(name, tags)
    const message =
      status === 'missing'
        ? texts.tagMissing(name)
        : status === 'ambiguous'
          ? texts.tagAmbiguous(name)
          : tag && literal.write && !isWritableTag(tag)
            ? texts.tagReadOnly(name)
            : undefined
    if (!message) continue
    const start = model.getPositionAt(literal.start)
    const end = model.getPositionAt(Math.max(literal.end, literal.start + 1))
    markers.push({
      severity: status === 'ok' ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Error,
      message,
      startLineNumber: start.lineNumber,
      startColumn: start.column,
      endLineNumber: end.lineNumber,
      endColumn: end.column,
    })
  }
  return markers
}
