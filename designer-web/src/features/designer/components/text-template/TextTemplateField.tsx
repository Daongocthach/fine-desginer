import { SymbolPicker } from '@/common/components/ui/symbol-picker'
import { MoreHorizontal, TriangleAlert } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'
import { Button } from '@/common/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/common/components/ui/dropdown-menu'
import { Popover, PopoverAnchor, PopoverContent } from '@/common/components/ui/popover'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useProjectGlossary } from '@/features/projects/hooks/useProjectLocalization'
import type { DesignerWidget, TextTemplateConfig } from '@/features/widgets/types'
import { aliasForTag, createTextTemplate, getTextTemplate, removeTemplateVariable, setTemplateVariable, TEXT_TEMPLATE_MAX_SOURCE_LENGTH, textTemplateIssues } from '@/features/widgets/utils/text-template'
import { OPEN_GLOSSARY_TERM_EVENT } from '../../constants/text-template.constants'
import { useDesignerActions, useDesignerStore } from '../../stores/designer.store'
import { parseValueMapSource } from '@/features/widgets/utils/text-template/text-template.value-map.utils'
import type { TagOption } from '../../utils/tag-picker.utils'
import { editorSourceOf, legacyTextBinding, placeholderDecimals, replaceSourceRange, setPlaceholderDecimals, staticTextConfig, templateAliasCount } from '../../utils/text-template-field.utils'
import { TagManagerDialog } from '../TagManagerDialog'
import { TextTemplateEditor, type TextTemplateEditorHandle, type TextTemplateRange } from './TextTemplateEditor'
import { TemplatePopoverBody, type PopoverState } from './TemplatePopoverBody'
import { LegacyTextContent } from './LegacyTextContent'
import { ValueTableMode, ValueTableSwitch } from './ValueTableControls'
import { useGlossaryInsertion, useTemplateFocusRequest } from './useTemplateEditorEvents'
import { issueMessage, useTemplateTags } from './text-template-field.hooks'

/** Tag manager popup: insert a new variable at `range`, or link the tag of `alias`. */
type TagDialogState = { kind: 'insert'; range: TextTemplateRange } | { kind: 'link'; alias: string } | null

const MAX_LISTED_ISSUES = 3

export interface TextTemplateFieldProps {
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
  const template = getTextTemplate(widget)
  if (template?.variables.length === 1 && parseValueMapSource(template.source))
    return <ValueTableMode widget={widget} projectId={projectId} template={template} />
  return (
    <TemplateContent
      widget={widget}
      projectId={projectId}
      headerAction={
        template?.variables.length === 1 ? <ValueTableSwitch widget={widget} template={template} /> : undefined
      }
    />
  )
}

function TemplateContent({
  widget,
  projectId,
  headerAction,
}: TextTemplateFieldProps & { headerAction?: ReactNode }) {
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
  const sessionRef = useRef(0)
  const pendingCursorRef = useRef<number | null>(null)
  const [popover, setPopover] = useState<PopoverState>(null)
  const [tagDialog, setTagDialog] = useState<TagDialogState>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const highlighted = useTemplateFocusRequest(widget.id, hostRef, editorRef)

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

  useGlossaryInsertion({ widgetId: widget.id, documentLocked, source, base, editorRef, commit })

  const insertionRange = (): TextTemplateRange =>
    editorRef.current?.getSelection() ?? { from: source.length, to: source.length }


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

  const popoverContent =
    popover && (popover.kind === 'insert' || popover.kind === 'token') ? (
      <TemplatePopoverBody
        popover={popover}
        tags={tags}
        loading={loading}
        error={error}
        onRetry={retry}
        tagById={tagById}
        tokenAlias={tokenAlias}
        tokenTagId={tokenTagId}
        tokenUses={tokenUses}
        tokenIssues={tokenIssues}
        decimals={popover.kind === 'token' ? placeholderDecimals(source, popover.from) : null}
        documentLocked={documentLocked}
        onInsert={insertVariable}
        onChangeDecimals={changeDecimals}
        onChooseTag={chooseTagFor}
        onLink={linkAlias}
        onUnlink={unlinkAlias}
      />
    ) : null

  return (
    <div className="group/template flex min-w-0 flex-col gap-2">
      <div className="text-template-toolbar flex h-6 items-center justify-between gap-2">
        <span id={labelId} className="text-2xs text-muted-foreground select-none">
          {t('designer.textTemplate.content')}
        </span>
        <div ref={buttonsRef} className="ml-auto flex items-center gap-0.5">
          {headerAction}
          <SymbolPicker
            inline
            disabled={documentLocked}
            onRestoreFocus={() => editorRef.current?.focus()}
            onInsert={(symbol) => {
              const range = insertionRange()
              const result = replaceSourceRange(source, range.from, range.to, symbol)
              if (result) commit({ ...base, source: result.source }, result.cursor)
              else setNotice(t('designer.textTemplate.issues.tooLong', { max: TEXT_TEMPLATE_MAX_SOURCE_LENGTH }))
            }}
          />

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
            'group/symbol relative min-w-0 rounded-lg transition-all duration-300',
            highlighted && 'ring-2 ring-primary/80 ring-offset-2 ring-offset-background bg-primary/5',
          )}
        >
          <SimpleTooltip content={t('designer.textTemplate.addVariableLabel')}>
            <Button
              ref={insertButtonRef}
              type="button"
              variant="ghost"
              size="xs"
              className="absolute right-1 top-1/2 z-10 h-6 -translate-y-1/2 px-1.5 font-mono text-2xs font-semibold text-primary hover:text-primary"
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
            'w-[380px]',
            'p-3.5 shadow-xl rounded-lg border border-border/80 bg-popover text-popover-foreground',
          )}
          side="bottom"
          aria-label={
            popover?.kind === 'insert'
              ? t('designer.textTemplate.addVariableLabel')
              : t('designer.textTemplate.variable', { alias: tokenAlias ?? '' })
          }
          onInteractOutside={(event) => {
            // The header and {+} buttons toggle the popover themselves.
            const target = event.target as Node
            if (buttonsRef.current?.contains(target) || insertButtonRef.current?.contains(target))
              event.preventDefault()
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
