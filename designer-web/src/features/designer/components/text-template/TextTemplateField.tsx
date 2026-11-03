import { SymbolPicker } from '@/common/components/ui/symbol-picker'
import { Info, Link2, MoreHorizontal, TriangleAlert } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'
import { Button } from '@/common/components/ui/button'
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Input } from '@/common/components/ui/input'
import { Popover, PopoverAnchor, PopoverContent } from '@/common/components/ui/popover'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useProjectGlossary } from '@/features/projects/hooks/useProjectLocalization'
import { glossaryToken } from '@/features/projects/utils/project-glossary.utils'
import { useProjectTags } from '@/features/tags/hooks'
import type { DesignerWidget, TextTemplateConfig, TextTemplateIssue } from '@/features/widgets/types'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import {
  aliasForTag,
  createTextTemplate,
  getTextTemplate,
  removeTemplateVariable,
  setTemplateVariable,
  getParsedTextTemplate,
  TEXT_TEMPLATE_MAX_SOURCE_LENGTH,
  textTemplateIssues,
} from '@/features/widgets/utils/text-template'
import {
  FOCUS_TEXT_TEMPLATE_EVENT,
  INSERT_GLOSSARY_TOKEN_EVENT,
  OPEN_GLOSSARY_TERM_EVENT,
  type GlossaryTokenRequest,
  type TextTemplateSampleId,
} from '../../constants/text-template.constants'
import { withGlossaryToken } from '../../utils/glossary-token.utils'
import { useInspectorSection } from '../../hooks/useInspectorSections'
import { useDesignerActions, useDesignerStore } from '../../stores/designer.store'
import type { TagOption } from '../../utils/tag-picker.utils'
import {
  convertLegacyTextBinding,
  editorSourceOf,
  legacyTextBinding,
  placeholderDecimals,
  replaceSourceRange,
  setPlaceholderDecimals,
  staticTextConfig,
  textTemplateSampleAlias,
  type LegacyConversionChange,
} from '../../utils/text-template-field.utils'
import { TagTokenDetails } from '../inspector/TagTokenDetails'
import { TagManagerDialog } from '../TagManagerDialog'
import { TagSearchCommand } from './TagSearchCommand'
import { TextTemplateEditor, type TextTemplateEditorHandle, type TextTemplateRange } from './TextTemplateEditor'
import { TextTemplateHelp } from './TextTemplateHelp'

type PopoverState =
  | { kind: 'token'; alias?: string; from: number; to: number; mode?: 'details' | 'search' }
  /** `range` is fixed when the popover opens: the caret if the editor had focus, else the end. */
  | { kind: 'insert'; range: TextTemplateRange }
  | { kind: 'help' }
  | null

/** Tag manager popup: insert a new variable at `range`, or link the tag of `alias`. */
type TagDialogState = { kind: 'insert'; range: TextTemplateRange } | { kind: 'link'; alias: string } | null

const MAX_LISTED_ISSUES = 3

interface TextTemplateFieldProps {
  widget: DesignerWidget
  projectId?: string
}

/**
 * Content of a TEXT widget: text with `{{alias | filter}}` placeholders linked
 * to tags, with a live preview. Widgets still fed by a legacy `text` binding
 * keep their editor until the user converts them.
 */
export function TextTemplateField({ widget, projectId }: TextTemplateFieldProps) {
  const legacy = legacyTextBinding(widget)
  if (legacy && !getTextTemplate(widget)) return <LegacyTextContent widget={widget} projectId={projectId} />
  return <TemplateContent widget={widget} projectId={projectId} />
}

function useTemplateTags(projectId?: string) {
  const { t } = useTranslation()
  const query = useProjectTags(projectId)
  const tags = useMemo(
    () => (query.data ?? []).filter((tag) => tagBelongsToProject(tag, projectId)),
    [projectId, query.data],
  )
  const error = query.error ? t('designer.textTemplate.loadTagsError') : null
  return { tags, loading: query.isLoading, error, retry: () => void query.refetch() }
}

function issueMessage(t: (key: string, options?: Record<string, unknown>) => string, issue: TextTemplateIssue) {
  return t(`designer.textTemplate.issues.${issue.code}`, { ...issue.params, close: '}}' })
}

function TemplateContent({ widget, projectId }: TextTemplateFieldProps) {
  const { t } = useTranslation()
  const actions = useDesignerActions()
  const documentLocked = useDesignerStore((state) => state.documentLocked)
  const { tags, loading, error, retry } = useTemplateTags(projectId)
  const template = getTextTemplate(widget)
  const source = editorSourceOf(widget)
  const variables = template?.variables
  const base: TextTemplateConfig = useMemo(
    () => template ?? createTextTemplate(source),
    // `source` only matters while there is no template yet.
    [template, source],
  )
  const tagById = useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags])
  // Linked tokens read `{tag name}` in the editor.
  const boundAliases = useMemo(
    () =>
      new Map(
        (variables ?? []).map((variable) => [variable.alias, tagById.get(variable.tagId)?.name ?? variable.alias]),
      ),
    [tagById, variables],
  )
  const issues = useMemo(() => textTemplateIssues(base), [base])
  const glossaryQuery = useProjectGlossary(projectId)
  const glossaryKeys = useMemo(
    () => (glossaryQuery.data ? new Set(glossaryQuery.data.map((term) => term.key)) : null),
    [glossaryQuery.data],
  )

  const editorRef = useRef<TextTemplateEditorHandle>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const buttonsRef = useRef<HTMLDivElement>(null)
  const insertButtonRef = useRef<HTMLButtonElement>(null)
  const helpButtonRef = useRef<HTMLButtonElement>(null)
  const sessionRef = useRef(0)
  const pendingCursorRef = useRef<number | null>(null)
  const [popover, setPopover] = useState<PopoverState>(null)
  const [tagDialog, setTagDialog] = useState<TagDialogState>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [, setContentSectionOpen] = useInspectorSection('design.content', true)
  const [highlighted, setHighlighted] = useState(false)

  const labelId = useId()
  const issuesId = useId()

  // Popovers are anchored at the clicked token or at the button that opened them.
  const popoverRef = useRef<PopoverState>(null)
  const boundAliasesRef = useRef(boundAliases)
  useLayoutEffect(() => {
    popoverRef.current = popover
    boundAliasesRef.current = boundAliases
  })
  const virtualAnchor = useRef({
    getBoundingClientRect: (): DOMRect => {
      const current = popoverRef.current
      const fallback = hostRef.current?.getBoundingClientRect() ?? new DOMRect()
      if (current?.kind === 'token') return editorRef.current?.rangeRect(current) ?? fallback
      if (current?.kind === 'insert') return insertButtonRef.current?.getBoundingClientRect() ?? fallback
      if (current?.kind === 'help') return helpButtonRef.current?.getBoundingClientRect() ?? fallback
      return fallback
    },
  })

  // The caret goes after an insert once the editor shows the new source (child effects run first).
  useEffect(() => {
    const cursor = pendingCursorRef.current
    if (cursor === null) return
    pendingCursorRef.current = null
    editorRef.current?.setSelection(cursor)
    if (!popoverRef.current) editorRef.current?.focus()
  }, [source])

  useEffect(() => {
    let timer: number | undefined
    const focusEditor = (event: Event) => {
      if ((event as CustomEvent<{ widgetId?: string }>).detail?.widgetId !== widget.id) return

      // Ensure the Design -> Content section is open
      setContentSectionOpen(true)

      // Highlight the content field with a soft visual ring
      setHighlighted(true)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setHighlighted(false), 2000)

      // Smoothly scroll the content section / field into view in the inspector
      const scrollToField = () => {
        const sectionEl =
          hostRef.current?.closest('[data-inspector-section]') || hostRef.current?.closest('section') || hostRef.current
        sectionEl?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        editorRef.current?.focus()
        editorRef.current?.setSelection(Number.MAX_SAFE_INTEGER)
      }

      scrollToField()
      window.requestAnimationFrame(scrollToField)
    }
    window.addEventListener(FOCUS_TEXT_TEMPLATE_EVENT, focusEditor)
    return () => {
      window.removeEventListener(FOCUS_TEXT_TEMPLATE_EVENT, focusEditor)
      window.clearTimeout(timer)
    }
  }, [setContentSectionOpen, widget.id])

  /** Typing: one undo step per focus session of the editor. */
  const handleSourceChange = (next: string) => {
    setNotice(null)
    actions.updateWidgetConfig(
      widget.id,
      { textTemplate: { ...base, source: next } },
      { historyGroup: `text-template:${widget.id}:${sessionRef.current}` },
    )
  }

  /** Insert, link, unlink: a separate undo step each. */
  const commit = (next: TextTemplateConfig, cursor?: number) => {
    actions.endHistoryGroup()
    if (cursor !== undefined) pendingCursorRef.current = cursor
    actions.updateWidgetConfig(widget.id, { textTemplate: next })
  }

  const insertionRange = (): TextTemplateRange =>
    editorRef.current?.getSelection() ?? { from: source.length, to: source.length }

  // The glossary attaches a term to this widget: at the caret if the user placed one, else to the text.
  const insertGlossaryRef = useRef<(request: GlossaryTokenRequest) => boolean>(() => false)
  useLayoutEffect(() => {
    insertGlossaryRef.current = ({ key, texts }) => {
      if (documentLocked) return false
      const selection = editorRef.current?.getSelection()
      if (!selection) {
        const next = withGlossaryToken(source, key, texts)
        if (next === null || next.length > TEXT_TEMPLATE_MAX_SOURCE_LENGTH) return false
        commit({ ...base, source: next }, next.length)
        return true
      }
      const result = replaceSourceRange(source, selection.from, selection.to, glossaryToken(key))
      if (!result) return false
      commit({ ...base, source: result.source }, result.cursor)
      return true
    }
  })
  useEffect(() => {
    const insert = (event: Event) => {
      const request = (event as CustomEvent<GlossaryTokenRequest>).detail
      if (request?.widgetId !== widget.id) return
      if (insertGlossaryRef.current(request)) event.preventDefault()
    }
    window.addEventListener(INSERT_GLOSSARY_TOKEN_EVENT, insert)
    return () => window.removeEventListener(INSERT_GLOSSARY_TOKEN_EVENT, insert)
  }, [widget.id])

  /** `{+}` button: at the caret while the editor is focused, otherwise at the end of the text. */
  const toggleInsert = () => {
    const focused = editorRef.current?.hasFocus() ?? false
    const range = focused ? insertionRange() : { from: source.length, to: source.length }
    if (projectId) {
      setPopover(null)
      setTagDialog({ kind: 'insert', range })
      return
    }
    setPopover((current) => (current?.kind === 'insert' ? null : { kind: 'insert', range }))
  }

  /** Picks the tag of `alias` in the tag manager popup (search popover without a project). */
  const chooseTagFor = (alias: string, from: number, to: number) => {
    if (projectId) {
      setPopover(null)
      setTagDialog({ kind: 'link', alias })
    } else setPopover({ kind: 'token', alias, from, to, mode: 'search' })
  }

  const insertVariable = (tag: Pick<TagOption, 'id' | 'name'>, range: TextTemplateRange) => {
    const alias = aliasForTag(base, tag)
    const result = replaceSourceRange(source, range.from, range.to, `{{${alias}}}`)
    setPopover(null)
    if (!result) {
      setNotice(t('designer.textTemplate.issues.tooLong', { max: TEXT_TEMPLATE_MAX_SOURCE_LENGTH }))
      return
    }
    commit(setTemplateVariable({ ...base, source: result.source }, alias, tag.id), result.cursor)
  }

  const insertSample = (syntax: string, id: TextTemplateSampleId) => {
    const alias = textTemplateSampleAlias(id)
    const range = insertionRange()
    const result = replaceSourceRange(source, range.from, range.to, syntax)
    if (!result) {
      setNotice(t('designer.textTemplate.issues.tooLong', { max: TEXT_TEMPLATE_MAX_SOURCE_LENGTH }))
      setPopover(null)
      return
    }
    commit({ ...base, source: result.source }, result.cursor)
    const from = result.cursor - syntax.length
    // An unlinked sample alias goes straight to tag selection (replacing the help popover).
    if (boundAliases.has(alias)) setPopover(null)
    else chooseTagFor(alias, from, result.cursor)
  }

  const linkAlias = (alias: string, tag: Pick<TagOption, 'id'>) => {
    commit(setTemplateVariable(base, alias, tag.id))
    setPopover(null)
  }

  const pickFromTagDialog = (tag: Pick<TagOption, 'id' | 'name'>) => {
    const target = tagDialog
    setTagDialog(null)
    if (target?.kind === 'insert') insertVariable(tag, target.range)
    else if (target?.kind === 'link') linkAlias(target.alias, tag)
    editorRef.current?.focus()
  }

  const unlinkAlias = (alias: string) => {
    commit(removeTemplateVariable(base, alias))
    setPopover(null)
  }

  const toStaticText = () => {
    actions.endHistoryGroup()
    actions.applyChanges({ patches: [{ id: widget.id, patch: { config: staticTextConfig(widget.config) } }] })
  }

  // An unlinked variable opens the tag manager right away; linked ones show their details first.
  const openToken = useCallback(
    (token: { alias?: string; from: number; to: number }) => {
      if (projectId && token.alias && !boundAliasesRef.current.has(token.alias)) {
        setPopover(null)
        setTagDialog({ kind: 'link', alias: token.alias })
        return
      }
      setPopover({ kind: 'token', alias: token.alias, from: token.from, to: token.to })
    },
    [projectId],
  )

  const toggleHelp = () => setPopover((current) => (current?.kind === 'help' ? null : { kind: 'help' }))

  const changeDecimals = (decimals: number | null) => {
    if (popover?.kind !== 'token') return
    const next = setPlaceholderDecimals(source, popover.from, decimals)
    if (next === null) return
    commit({ ...base, source: next })
    setPopover(null)
  }

  const tokenAlias = popover?.kind === 'token' ? popover.alias : undefined
  const tokenTagId = tokenAlias ? base.variables.find((variable) => variable.alias === tokenAlias)?.tagId : undefined
  const tokenUses = tokenAlias ? templateAliasCount(source, tokenAlias) : 0
  const tokenIssues =
    popover?.kind === 'token'
      ? issues.filter((issue) => issue.code !== 'unbound' && issue.from >= popover.from && issue.to <= popover.to)
      : []
  const listedIssues = issues.slice(0, MAX_LISTED_ISSUES)

  let popoverContent: ReactNode = null
  if (popover?.kind === 'help') {
    popoverContent = <TextTemplateHelp onInsert={insertSample} />
  } else if (popover?.kind === 'insert') {
    popoverContent = (
      <TagSearchCommand
        tags={tags}
        loading={loading}
        error={error}
        onRetry={retry}
        onSelect={(tag) => insertVariable(tag, popover.range)}
      />
    )
  } else if (popover?.kind === 'token' && tokenAlias && tokenTagId && popover.mode !== 'search') {
    popoverContent = (
      <TagTokenDetails
        tagId={tokenTagId}
        tag={tagById.get(tokenTagId)}
        decimals={placeholderDecimals(source, popover.from)}
        onDecimalsChange={changeDecimals}
        disabled={documentLocked}
        onChangeTag={() => chooseTagFor(tokenAlias, popover.from, popover.to)}
        onUnbind={() => unlinkAlias(tokenAlias)}
      >
        {tokenUses > 1 && (
          <p className="text-2xs text-muted-foreground">
            {t('designer.textTemplate.sharedAlias', { alias: tokenAlias })}
          </p>
        )}
      </TagTokenDetails>
    )
  } else if (popover?.kind === 'token') {
    popoverContent = (
      <div className="flex flex-col gap-2">
        <p className="truncate text-sm font-semibold">
          {tokenAlias
            ? t('designer.textTemplate.variable', { alias: tokenAlias })
            : t('designer.textTemplate.invalidToken')}
        </p>
        {tokenIssues.map((issue, index) => (
          <p key={index} className="flex items-start gap-1.5 text-destructive">
            <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            {issueMessage(t, issue)}
          </p>
        ))}
        {tokenAlias && (
          <>
            {tokenUses > 1 && (
              <p className="text-2xs text-muted-foreground">
                {t('designer.textTemplate.sharedAlias', { alias: tokenAlias })}
              </p>
            )}
            <TagSearchCommand
              tags={tags}
              loading={loading}
              error={error}
              onRetry={retry}
              selectedTagId={tokenTagId}
              onSelect={(tag) => linkAlias(tokenAlias, tag)}
            />
            {tokenTagId && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="self-start text-destructive hover:text-destructive"
                onClick={() => unlinkAlias(tokenAlias)}
              >
                {t('designer.textTemplate.unlink')}
              </Button>
            )}
          </>
        )}
      </div>
    )
  }

  return (
    <div className="group/template flex min-w-0 flex-col gap-2">
      <div className="flex h-6 items-center justify-between gap-2">
        <span id={labelId} className="text-2xs text-muted-foreground select-none">
          {t('designer.textTemplate.content')}
        </span>
        <div ref={buttonsRef} className="ml-auto flex items-center gap-0.5">
          <SimpleTooltip content={t('designer.textTemplate.help')}>
            <Button
              ref={helpButtonRef}
              type="button"
              variant="ghost"
              size="icon-xs"
              // Help is shown only while the field is hovered or focused, like the symbol picker.
              className="opacity-0 transition-opacity group-hover/template:opacity-100 group-focus-within/template:opacity-100 aria-expanded:opacity-100 [@media(hover:none)]:opacity-100"
              aria-label={t('designer.textTemplate.help')}
              aria-haspopup="dialog"
              aria-expanded={popover?.kind === 'help'}
              onMouseDown={(event) => event.preventDefault()}
              onClick={toggleHelp}
            >
              <Info className="size-3.5" aria-hidden="true" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content={t('designer.textTemplate.addVariableLabel')}>
            <Button
              ref={insertButtonRef}
              type="button"
              variant="ghost"
              size="xs"
              className="h-6 px-1.5 font-mono text-2xs font-semibold text-primary hover:text-primary"
              aria-label={t('designer.textTemplate.addVariableLabel')}
              aria-haspopup="dialog"
              aria-expanded={popover?.kind === 'insert'}
              disabled={documentLocked}
              // Keeps the editor focus and caret, which decide where the variable goes.
              onMouseDown={(event) => event.preventDefault()}
              onClick={toggleInsert}
            >
              <span aria-hidden="true">{'{+}'}</span>
            </Button>
          </SimpleTooltip>
          {template && (
            <DropdownMenu modal={false}>
              <SimpleTooltip content={t('designer.textTemplate.moreActions')}>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t('designer.textTemplate.moreActions')}
                    disabled={documentLocked}
                  >
                    <MoreHorizontal className="size-3.5" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
              </SimpleTooltip>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={toStaticText}>{t('designer.textTemplate.toStatic')}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
      <Popover open={popover !== null} onOpenChange={(open) => !open && setPopover(null)}>
        <PopoverAnchor virtualRef={virtualAnchor} />
        <div
          ref={hostRef}
          className={cn(
            'group/symbol relative min-w-0 rounded-lg pr-8 transition-all duration-300',
            highlighted && 'ring-2 ring-primary/80 ring-offset-2 ring-offset-background bg-primary/5',
          )}
        >
          <SymbolPicker
            disabled={documentLocked}
            onRestoreFocus={() => editorRef.current?.focus()}
            onInsert={(symbol) => {
              const range = insertionRange()
              const result = replaceSourceRange(source, range.from, range.to, symbol)
              if (result) commit({ ...base, source: result.source }, result.cursor)
              else setNotice(t('designer.textTemplate.issues.tooLong', { max: TEXT_TEMPLATE_MAX_SOURCE_LENGTH }))
            }}
          />
          <TextTemplateEditor
            ref={editorRef}
            value={source}
            boundAliases={boundAliases}
            glossaryKeys={glossaryKeys}
            labelledBy={labelId}
            describedBy={listedIssues.length > 0 ? issuesId : undefined}
            placeholder={t('designer.textTemplate.placeholder')}
            disabled={documentLocked}
            invalid={issues.some((issue) => issue.code !== 'unbound')}
            onChange={handleSourceChange}
            onTokenActivate={openToken}
            onGlossaryTokenActivate={(key) =>
              window.dispatchEvent(new CustomEvent(OPEN_GLOSSARY_TERM_EVENT, { detail: { key } }))
            }
            onUndo={actions.undo}
            onRedo={actions.redo}
            onFocus={() => {
              sessionRef.current += 1
            }}
          />
        </div>
        <PopoverContent
          className={cn(
            popover?.kind === 'help' ? 'w-[420px]' : 'w-[380px]',
            'p-3.5 shadow-xl rounded-lg border border-border/80 bg-popover text-popover-foreground',
          )}
          side="bottom"
          aria-label={
            popover?.kind === 'help'
              ? t('designer.textTemplate.helpTitle')
              : popover?.kind === 'insert'
                ? t('designer.textTemplate.addVariableLabel')
                : t('designer.textTemplate.variable', { alias: tokenAlias ?? '' })
          }
          onInteractOutside={(event) => {
            // The header buttons toggle the popover themselves.
            if (buttonsRef.current?.contains(event.target as Node)) event.preventDefault()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            editorRef.current?.focus()
          }}
        >
          {popoverContent}
        </PopoverContent>
      </Popover>
      {projectId && (
        <TagManagerDialog
          projectId={projectId}
          open={tagDialog !== null}
          onOpenChange={(open) => !open && setTagDialog(null)}
          description={
            tagDialog?.kind === 'link' ? t('designer.textTemplate.variable', { alias: tagDialog.alias }) : undefined
          }
          attachedTagIds={
            tagDialog?.kind === 'link'
              ? base.variables
                  .filter((variable) => variable.alias === tagDialog.alias)
                  .map((variable) => variable.tagId)
              : []
          }
          onPickTag={pickFromTagDialog}
        />
      )}
      {(listedIssues.length > 0 || notice) && (
        <ul id={issuesId} className="flex flex-col gap-1 text-2xs">
          {notice && (
            <li className="flex items-start gap-1.5 text-destructive" role="alert">
              <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
              {notice}
            </li>
          )}
          {listedIssues.map((issue, index) => (
            <li
              key={`${issue.code}:${issue.from}:${index}`}
              className={
                issue.code === 'unbound'
                  ? 'flex items-start gap-1.5 text-warning'
                  : 'flex items-start gap-1.5 text-destructive'
              }
            >
              <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">
                {issueMessage(t, issue)}{' '}
                {issue.code === 'unbound' && (
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    className="h-auto px-0 py-0 text-2xs"
                    onClick={() =>
                      openToken({ alias: String(issue.params?.alias ?? ''), from: issue.from, to: issue.to })
                    }
                  >
                    {t('designer.textTemplate.chooseTag')}
                  </Button>
                )}
              </span>
            </li>
          ))}
          {issues.length > MAX_LISTED_ISSUES && (
            <li className="text-muted-foreground">
              {t('designer.textTemplate.issuesMore', { count: issues.length - MAX_LISTED_ISSUES })}
            </li>
          )}
        </ul>
      )}
      {base.variables.length > 0 && (
        <p className="sr-only">
          {base.variables
            .map((variable) => `${variable.alias}: ${tagById.get(variable.tagId)?.name ?? variable.tagId}`)
            .join(', ')}
        </p>
      )}
    </div>
  )
}

function templateAliasCount(source: string, alias: string): number {
  return getParsedTextTemplate(source).placeholders.filter((placeholder) => placeholder.alias === alias).length
}

const CHANGE_KEYS: Record<LegacyConversionChange, string> = {
  decimals: 'designer.textTemplate.changes.decimals',
  transform: 'designer.textTemplate.changes.transform',
  rules: 'designer.textTemplate.changes.rules',
  invert: 'designer.textTemplate.changes.invert',
  write: 'designer.textTemplate.changes.write',
}

/** Text widget fed by a legacy `text` binding: unchanged editing plus an explicit conversion. */
function LegacyTextContent({ widget, projectId }: TextTemplateFieldProps) {
  const { t } = useTranslation()
  const actions = useDesignerActions()
  const documentLocked = useDesignerStore((state) => state.documentLocked)
  const { tags } = useTemplateTags(projectId)
  const binding = legacyTextBinding(widget)!
  const tag = tags.find((item) => item.id === binding.tagId) ?? {
    id: binding.tagId!,
    name: binding.tag?.name ?? 'tag',
  }
  const conversion = convertLegacyTextBinding(binding, tag, widget.config.text)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    const focusLegacy = (event: Event) => {
      if ((event as CustomEvent<{ widgetId?: string }>).detail?.widgetId !== widget.id) return
      const target = document.getElementById(`legacy-text-input-${widget.id}`)
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      target?.focus()
    }
    window.addEventListener(FOCUS_TEXT_TEMPLATE_EVENT, focusLegacy)
    return () => window.removeEventListener(FOCUS_TEXT_TEMPLATE_EVENT, focusLegacy)
  }, [widget.id])

  const convert = () => {
    setConfirming(false)
    actions.endHistoryGroup()
    // Template and binding removal are one undo step; the binding cannot come back by itself.
    actions.applyChanges({
      patches: [
        {
          id: widget.id,
          patch: { bindings: (widget.bindings ?? []).filter((item) => item !== binding) },
          config: { textTemplate: conversion.template },
        },
      ],
    })
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Input
        enableSymbols
        id={`legacy-text-input-${widget.id}`}
        label={t('designer.properties.text')}
        value={typeof widget.config.text === 'string' ? widget.config.text : ''}
        onChange={(event) =>
          actions.updateWidgetConfig(
            widget.id,
            { text: event.target.value },
            { historyGroup: `config:${widget.id}:text` },
          )
        }
        className="h-8 text-xs"
      />
      <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-2.5">
        <p className="flex items-start gap-1.5 text-2xs text-muted-foreground">
          <Link2 className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{t('designer.textTemplate.legacyTitle', { tag: tag.name })}</span>
        </p>
        <p className="text-2xs text-muted-foreground">{t('designer.textTemplate.legacyDescription')}</p>
        <Button
          type="button"
          variant="outline"
          size="xs"
          className="self-start"
          disabled={documentLocked}
          onClick={() => (conversion.changes.length > 0 ? setConfirming(true) : convert())}
        >
          {t('designer.textTemplate.convert')}
        </Button>
      </div>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('designer.textTemplate.convertTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('designer.textTemplate.convertChanges')}</AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
            {conversion.changes.map((change) => (
              <li key={change}>{t(CHANGE_KEYS[change])}</li>
            ))}
          </ul>
          <code className="block break-all rounded-md bg-muted px-2 py-1 font-mono text-xs">
            {conversion.template.source}
          </code>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={convert}>{t('designer.textTemplate.convertConfirm')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
