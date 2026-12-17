/** Link from a template alias (`{{temp}}`) to a project tag. */
export interface TextTemplateVariable {
  alias: string
  tagId: string
}

/**
 * Text content with placeholders, stored as `widget.config.textTemplate` of a
 * TEXT widget. When present it is the source of the widget text; a legacy
 * `text` binding no longer overrides it.
 */
export interface TextTemplateConfig {
  version: 1
  source: string
  /** Mappings may outlive their placeholder (edit/undo); unused ones are not read. */
  variables: TextTemplateVariable[]
}

export type TextTemplateIssueCode =
  | 'unclosed'
  | 'missingAlias'
  | 'invalidAlias'
  | 'unexpectedToken'
  | 'unterminatedString'
  | 'unknownFilter'
  | 'missingFilter'
  | 'fixedArg'
  | 'boolArgs'
  | 'durationArgs'
  | 'mapArgs'
  | 'fallbackArg'
  | 'fallbackNotLast'
  | 'tooManyPlaceholders'
  | 'tooLong'
  | 'unbound'

/** Problem found in a template; `from`/`to` are source offsets for highlighting. */
export interface TextTemplateIssue {
  code: TextTemplateIssueCode
  from: number
  to: number
  params?: Record<string, string | number>
}

export interface TextTemplateArg {
  kind: 'string' | 'number' | 'word'
  /** Unescaped value of strings, the literal text otherwise. */
  value: string
  from: number
  to: number
}

export interface TextTemplateFilter {
  name: string
  args: TextTemplateArg[]
  from: number
  to: number
}

export interface TextTemplateTextSegment {
  type: 'text'
  /** Displayed text (`\{{` already turned into `{{`). */
  value: string
  from: number
  to: number
}

export interface TextTemplatePlaceholderSegment {
  type: 'placeholder'
  from: number
  to: number
  /** False when the line or source ended before `}}`. */
  closed: boolean
  alias?: string
  aliasFrom?: number
  aliasTo?: number
  filters: TextTemplateFilter[]
  /** Syntax issues of this placeholder; a placeholder with issues renders as `--`. */
  issues: TextTemplateIssue[]
}

export type TextTemplateSegment = TextTemplateTextSegment | TextTemplatePlaceholderSegment

export interface ParsedTextTemplate {
  source: string
  segments: TextTemplateSegment[]
  placeholders: TextTemplatePlaceholderSegment[]
  /** Template-wide issues (limits). */
  issues: TextTemplateIssue[]
}

export type TextTemplateStatus = 'static' | 'ok' | 'partial' | 'none'

export interface TextTemplateResolution {
  text: string
  /**
   * `static`: no linked placeholder; `ok`: every linked tag has a value;
   * `partial`: some linked tags have no usable value; `none`: none has one.
   */
  status: TextTemplateStatus
  /** Linked aliases (in order of first use). */
  boundAliases: string[]
  /** Linked aliases whose tag has no usable reading. */
  missingAliases: string[]
  unboundAliases: string[]
}
