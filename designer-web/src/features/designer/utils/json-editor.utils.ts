import i18n from '@/i18n/config'

export type JsonEditorDocument = unknown

/** A problem found in the parsed document; `path` points at the field (e.g. `widgets[2].width`). */
export interface JsonEditorIssue {
  /** `structure`: the document shape; `validator`: project-specific validation passed by the caller. */
  kind: 'structure' | 'validator'
  path: string
  message: string
}

export interface JsonEditorSyntaxError {
  message: string
  /** 1-based position of the error, when the parser reports one. */
  line?: number
  column?: number
}

export interface JsonEditorAnalysis {
  /** The parsed document, or null when the text is not valid JSON. */
  document: JsonEditorDocument | null
  syntaxError: JsonEditorSyntaxError | null
  issues: JsonEditorIssue[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Number ranges accepted by the save API (see the server's widget position
 * checks), so the editor reports what the server would reject.
 */
const NUMBER_RULES: Record<string, { min: number; max: number; integer?: boolean }> = {
  x: { min: -1_000_000, max: 1_000_000 },
  y: { min: -1_000_000, max: 1_000_000 },
  width: { min: 1, max: 100_000 },
  height: { min: 1, max: 100_000 },
  rotation: { min: -36_000, max: 36_000 },
  zIndex: { min: -1_000_000, max: 1_000_000, integer: true },
}

function structure(path: string, message: string): JsonEditorIssue {
  return { kind: 'structure', path, message }
}

function validateNumbers(source: Record<string, unknown>, path: string, issues: JsonEditorIssue[]) {
  for (const [field, rule] of Object.entries(NUMBER_RULES)) {
    if (!(field in source)) continue
    const value = source[field]
    const fieldPath = `${path}.${field}`
    if (typeof value !== 'number') {
      issues.push(structure(fieldPath, i18n.t('designer.jsonEditor.errors.mustBeNumber', { path: fieldPath })))
    } else if (!Number.isFinite(value)) {
      // JSON has no NaN/Infinity, but 1e400 parses to Infinity.
      issues.push(structure(fieldPath, i18n.t('designer.jsonEditor.errors.mustBeFinite', { path: fieldPath })))
    } else if (rule.integer && !Number.isInteger(value)) {
      issues.push(structure(fieldPath, i18n.t('designer.jsonEditor.errors.mustBeInteger', { path: fieldPath })))
    } else if (value < rule.min || value > rule.max) {
      issues.push(
        structure(
          fieldPath,
          i18n.t('designer.jsonEditor.errors.outOfRange', { path: fieldPath, min: rule.min, max: rule.max }),
        ),
      )
    }
  }
}

// Messages are translated at call time so they follow the current UI language.
function validateWidgetList(value: unknown, path: string, issues: JsonEditorIssue[]) {
  if (!Array.isArray(value)) {
    issues.push(structure(path, i18n.t('designer.jsonEditor.errors.mustBeWidgetList', { path })))
    return
  }

  const pathById = new Map<string, string>()
  const parentById = new Map<string, string>()
  value.forEach((widget, index) => {
    const widgetPath = `${path}[${index}]`
    if (!isRecord(widget)) {
      issues.push(structure(widgetPath, i18n.t('designer.jsonEditor.errors.mustBeObject', { path: widgetPath })))
      return
    }

    if (typeof widget.type !== 'string' || widget.type.trim() === '') {
      issues.push(
        structure(`${widgetPath}.type`, i18n.t('designer.jsonEditor.errors.required', { path: `${widgetPath}.type` })),
      )
    }

    if ('id' in widget && widget.id !== undefined) {
      if (typeof widget.id !== 'string' || widget.id.trim() === '') {
        issues.push(
          structure(
            `${widgetPath}.id`,
            i18n.t('designer.jsonEditor.errors.mustBeString', { path: `${widgetPath}.id` }),
          ),
        )
      } else {
        const otherPath = pathById.get(widget.id)
        if (otherPath) {
          issues.push(
            structure(
              `${widgetPath}.id`,
              i18n.t('designer.jsonEditor.errors.duplicateId', { path: `${widgetPath}.id`, id: widget.id, otherPath }),
            ),
          )
        } else {
          pathById.set(widget.id, widgetPath)
          if (typeof widget.parentWidgetId === 'string' && widget.parentWidgetId)
            parentById.set(widget.id, widget.parentWidgetId)
        }
      }
    }

    const parentId = widget.parentWidgetId
    if (parentId !== undefined && parentId !== null && typeof parentId !== 'string') {
      issues.push(
        structure(
          `${widgetPath}.parentWidgetId`,
          i18n.t('designer.jsonEditor.errors.mustBeString', { path: `${widgetPath}.parentWidgetId` }),
        ),
      )
    }

    validateNumbers(widget, widgetPath, issues)
    // The `position` shape of the save API is accepted as well.
    if (isRecord(widget.position)) validateNumbers(widget.position, `${widgetPath}.position`, issues)
  })

  // Parents must be widgets of the same document, and the hierarchy must be a tree.
  for (const [id, parentId] of parentById) {
    const parentPath = `${pathById.get(id)}.parentWidgetId`
    if (parentId === id) {
      issues.push(structure(parentPath, i18n.t('designer.jsonEditor.errors.selfParent', { path: parentPath })))
    } else if (!pathById.has(parentId)) {
      issues.push(
        structure(parentPath, i18n.t('designer.jsonEditor.errors.unknownParent', { path: parentPath, id: parentId })),
      )
    }
  }
  const reported = new Set<string>()
  for (const id of parentById.keys()) {
    const seen = new Set<string>()
    let current: string | undefined = id
    while (current && !seen.has(current)) {
      seen.add(current)
      current = parentById.get(current)
    }
    // `current` is set when the walk returned to a visited widget: a cycle. Report it once.
    if (current && current !== parentById.get(current) && !reported.has(current)) {
      const cycle: string[] = []
      let member: string | undefined = current
      do {
        cycle.push(member)
        reported.add(member)
        member = parentById.get(member)
      } while (member && member !== current)
      const parentPath = `${pathById.get(current)}.parentWidgetId`
      issues.push(
        structure(
          parentPath,
          i18n.t('designer.jsonEditor.errors.parentCycle', { path: parentPath, ids: cycle.join(' → ') }),
        ),
      )
    }
  }
}

/** Structural problems of a parsed document, with field paths. Extra schema fields remain allowed. */
export function findDesignerJsonIssues(document: JsonEditorDocument): JsonEditorIssue[] {
  const issues: JsonEditorIssue[] = []
  if (Array.isArray(document)) {
    validateWidgetList(document, 'root', issues)
    return issues
  }
  if (!isRecord(document)) return [structure('root', i18n.t('designer.jsonEditor.errors.rootInvalid'))]

  if ('widgets' in document) validateWidgetList(document.widgets, 'widgets', issues)
  else issues.push(structure('widgets', i18n.t('designer.jsonEditor.errors.widgetsRequired')))

  const screen = document.screen
  if (screen !== undefined) {
    if (!isRecord(screen)) {
      issues.push(structure('screen', i18n.t('designer.jsonEditor.errors.mustBeObject', { path: 'screen' })))
    } else if ('widgets' in screen) {
      validateWidgetList(screen.widgets, 'screen.widgets', issues)
    }
  }

  return issues
}

/** Lightweight structural validation; extra schema fields remain allowed. */
export function validateDesignerJson(document: JsonEditorDocument): string[] {
  return findDesignerJsonIssues(document).map((issue) => issue.message)
}

/** Line and column (1-based) of `offset` in `text`. */
function lineAndColumn(text: string, offset: number) {
  let line = 1
  let lineStart = 0
  for (let index = 0; index < offset && index < text.length; index += 1) {
    if (text.charCodeAt(index) === 10) {
      line += 1
      lineStart = index + 1
    }
  }
  return { line, column: offset - lineStart + 1 }
}

/**
 * Offset of the first JSON syntax error, found by a minimal recursive-descent
 * scan. Only used after `JSON.parse` failed, because some engines (e.g. V8)
 * do not report the position.
 */
class JsonScanError extends Error {
  constructor(readonly offset: number) {
    super('JSON syntax error')
  }
}

export function findJsonErrorOffset(text: string): number | null {
  let index = 0
  const fail = (): never => {
    throw new JsonScanError(index)
  }
  const skipSpace = () => {
    while (index < text.length && ' \t\n\r'.includes(text[index])) index += 1
  }
  const expectLiteral = (literal: string) => {
    for (const character of literal) {
      if (text[index] !== character) fail()
      index += 1
    }
  }
  const parseString = () => {
    index += 1 // opening quote
    while (index < text.length) {
      const character = text[index]
      if (character === '"') {
        index += 1
        return
      }
      if (character === '\\') {
        index += 1
        if (text[index] === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(text.slice(index + 1, index + 5))) fail()
          index += 5
        } else if ('"\\/bfnrt'.includes(text[index] ?? '')) index += 1
        else fail()
      } else if (character.charCodeAt(0) < 0x20) fail()
      else index += 1
    }
    fail()
  }
  const parseNumber = () => {
    const match = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(index))
    if (!match) return fail()
    index += match[0].length
  }
  const parseValue = (): void => {
    skipSpace()
    const character = text[index]
    if (character === '{') {
      index += 1
      skipSpace()
      if (text[index] === '}') {
        index += 1
        return
      }
      for (;;) {
        skipSpace()
        if (text[index] !== '"') fail()
        parseString()
        skipSpace()
        if (text[index] !== ':') fail()
        index += 1
        parseValue()
        skipSpace()
        if (text[index] === ',') index += 1
        else if (text[index] === '}') {
          index += 1
          return
        } else fail()
      }
    }
    if (character === '[') {
      index += 1
      skipSpace()
      if (text[index] === ']') {
        index += 1
        return
      }
      for (;;) {
        parseValue()
        skipSpace()
        if (text[index] === ',') index += 1
        else if (text[index] === ']') {
          index += 1
          return
        } else fail()
      }
    }
    if (character === '"') return parseString()
    if (character === 't') return expectLiteral('true')
    if (character === 'f') return expectLiteral('false')
    if (character === 'n') return expectLiteral('null')
    parseNumber()
  }
  try {
    parseValue()
    skipSpace()
    return index < text.length ? index : null
  } catch (error) {
    if (error instanceof JsonScanError) return Math.min(error.offset, text.length)
    throw error
  }
}

/** Reads the error position from the engine's message (`position 42` or `line 3 column 5`), or scans for it. */
function toSyntaxError(error: unknown, text: string): JsonEditorSyntaxError {
  const message = error instanceof Error ? error.message : i18n.t('designer.jsonEditor.invalidJson')
  const lineColumn = /line (\d+) column (\d+)/i.exec(message)
  if (lineColumn) return { message, line: Number(lineColumn[1]), column: Number(lineColumn[2]) }
  const position = /position (\d+)/i.exec(message)
  const offset = position ? Number(position[1]) : findJsonErrorOffset(text)
  return offset === null ? { message } : { message, ...lineAndColumn(text, offset) }
}

/**
 * Parses the editor text once and validates the result: syntax errors, then
 * structural issues, then the caller's project-specific validation.
 */
export function analyzeDesignerJson(
  text: string,
  validate?: (document: JsonEditorDocument) => string[],
): JsonEditorAnalysis {
  let document: JsonEditorDocument
  try {
    document = JSON.parse(text) as JsonEditorDocument
  } catch (error) {
    return { document: null, syntaxError: toSyntaxError(error, text), issues: [] }
  }
  const issues = findDesignerJsonIssues(document)
  for (const message of validate?.(document) ?? []) issues.push({ kind: 'validator', path: '', message })
  return { document, syntaxError: null, issues }
}

/** One message for a syntax error, with its position when known. */
export function formatJsonSyntaxError(error: JsonEditorSyntaxError): string {
  return error.line !== undefined
    ? i18n.t('designer.jsonEditor.syntaxErrorAt', { line: error.line, column: error.column, message: error.message })
    : i18n.t('designer.jsonEditor.syntaxError', { message: error.message })
}
