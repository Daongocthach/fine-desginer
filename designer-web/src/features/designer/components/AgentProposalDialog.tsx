import { useTranslation } from 'react-i18next'
import type { AgentGlossaryOperation, AgentProposal, AgentTagOperation } from '@/features/designer/types'
import { useProjectGlossary, useProjectLanguages } from '@/features/projects/hooks/useProjectLocalization'
import { applyGlossaryToWidgets } from '@/features/projects/utils/project-glossary.utils'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { Button } from '@/common/components/ui/button'
import { WidgetRenderer } from '@/features/widgets/components/WidgetRenderer'
import { normalizeWidget } from '@/features/widgets/utils/widget-model.utils'
import type { DesignerScreen } from '@/features/designer/types'
import { proposalChangeCount } from '../utils/agent-auto-apply.utils'
import { AgentScreenDesignList } from './AgentScreenDesignList'

export function AgentProposalDialog({
  proposal,
  screen,
  targetScreenName,
  applying,
  applied = false,
  title,
  discarding = false,
  onApply,
  onDiscard,
  onClose,
}: {
  proposal: AgentProposal
  screen: DesignerScreen
  /** The proposal was made on another screen than the open one; it is applied there. */
  targetScreenName?: string
  applying: boolean
  /** Already applied from the history: shown for review only. */
  applied?: boolean
  /** Replaces the default title (e.g. a proposal of an MCP client). */
  title?: string
  discarding?: boolean
  /** Shows a button that drops the proposal. */
  onDiscard?: () => void
  onClose: () => void
  onApply: () => void
}) {
  const { t } = useTranslation()
  const design = proposal.normalizedProposal.design
  const glossaryOperations = proposal.glossaryOperations ?? []
  const storedGlossary = useProjectGlossary(screen.projectId).data
  const languages = useProjectLanguages(screen.projectId).data
  const defaultLocale = languages?.find((language) => language.isDefault)?.locale ?? languages?.[0]?.locale
  // `{t.key}` texts show their default-language text, new terms of the proposal included.
  const glossary = [
    ...(storedGlossary ?? []).map((term) => {
      const added = glossaryOperations.find((operation) => operation.key === term.key)
      return added ? { key: term.key, texts: { ...added.texts, ...term.texts } } : term
    }),
    ...glossaryOperations.filter((operation) => !storedGlossary?.some((term) => term.key === operation.key)),
  ]
  const rendered = design.widgets.map((widget) =>
    normalizeWidget({
      ...widget,
      bindings: widget.bindings?.map((binding) => ({ ...binding })),
      actions: widget.actions?.map((action) => ({ ...action })),
    }),
  )
  const next = defaultLocale ? applyGlossaryToWidgets(rendered, glossary, defaultLocale, defaultLocale) : rendered
  const added = proposal.operations.filter((operation) => operation.type === 'ADD_WIDGET').length
  const updated = proposal.operations.filter((operation) => operation.type === 'UPDATE_WIDGET').length
  const removed = proposal.operations.filter((operation) => operation.type === 'REMOVE_WIDGET').length
  const screenUpdated = proposal.operations.some((operation) => operation.type === 'UPDATE_SCREEN')
  const summaryValues = { total: proposal.operations.length, added, updated, removed, model: proposal.model }
  const tagOperations = proposal.tagOperations ?? []
  const tagCounts = {
    created: tagOperations.filter((operation) => operation.type === 'CREATE_TAG').length,
    updated: tagOperations.filter((operation) => operation.type === 'UPDATE_TAG').length,
    deleted: tagOperations.filter((operation) => operation.type === 'DELETE_TAG').length,
  }
  const screenOperations = proposal.screenOperations ?? []
  const screenDesigns = proposal.screenDesigns ?? []
  const changeCount = proposalChangeCount(proposal)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent aria-describedby={undefined} className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-5xl flex-col">
        <DialogHeader>
          <DialogTitle>{title ?? t('designer.agent.proposal.title')}</DialogTitle>
        </DialogHeader>
        <p className="text-sm">
          {screenUpdated
            ? t('designer.agent.proposal.summaryWithScreen', summaryValues)
            : t('designer.agent.proposal.summary', summaryValues)}
        </p>
        {targetScreenName !== undefined && (
          <p className="rounded-md border border-warning/40 bg-warning/10 px-2 py-1 text-xs">
            {t('designer.agent.screens.proposalFor', { name: targetScreenName })}
          </p>
        )}
        {proposal.normalizedProposal.assistantMessage && (
          <p className="text-xs text-muted-foreground">{proposal.normalizedProposal.assistantMessage}</p>
        )}
        {proposal.lint && (
          <p className="text-xs text-muted-foreground">
            {t('designer.agent.proposal.lint', { score: proposal.lint.score })}
          </p>
        )}
        <div className="min-h-40 flex-1 overflow-auto rounded-md border border-border bg-muted p-3">
          <div
            className="relative overflow-hidden"
            style={{
              width: screen.width,
              height: screen.height,
              background: design.screen?.background ?? screen.background ?? '#ffffff',
              zoom: Math.min(1, 800 / screen.width),
            }}
          >
            {next.map((widget) => (
              <div
                key={widget.id}
                className="pointer-events-none absolute"
                style={{
                  left: widget.x,
                  top: widget.y,
                  width: widget.width,
                  height: widget.height,
                  zIndex: widget.zIndex,
                  transform: `rotate(${widget.rotation}deg)`,
                }}
              >
                <WidgetRenderer widget={widget} projectId={screen.projectId} />
              </div>
            ))}
          </div>
        </div>
        {proposal.warnings.length > 0 && (
          <ul className="max-h-24 overflow-auto text-xs text-warning">
            {proposal.warnings.map((warning, index) => (
              <li key={index}>{warning}</li>
            ))}
          </ul>
        )}
        {screenOperations.length > 0 && (
          <section className="rounded-md border border-border p-2 text-xs">
            <p className="font-medium">
              {t('designer.agent.proposal.screenTitle', { count: screenOperations.length })}
            </p>
            <p className="mt-1 truncate text-success">
              {screenOperations.map((operation) => operation.name).join(', ')}
            </p>
          </section>
        )}
        {screenDesigns.length > 0 && <AgentScreenDesignList designs={screenDesigns} />}
        {glossaryOperations.length > 0 && <GlossaryOperationList operations={glossaryOperations} />}
        {tagOperations.length > 0 && <TagOperationList operations={tagOperations} counts={tagCounts} />}
        {proposal.steps && proposal.steps.length > 0 && (
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer select-none">
              {t('designer.agent.proposal.steps', { count: proposal.steps.length })}
            </summary>
            <ol className="mt-1 max-h-28 list-decimal overflow-auto pl-5">
              {proposal.steps.map((step, index) => (
                <li key={index} className={step.ok ? undefined : 'text-warning'}>
                  {step.summary}
                </li>
              ))}
            </ol>
          </details>
        )}
        <p className="text-xs text-muted-foreground">{t('designer.agent.proposal.note')}</p>
        <DialogFooter>
          {onDiscard && (
            <Button
              variant="outline"
              className="mr-auto text-destructive"
              disabled={applying || discarding}
              onClick={onDiscard}
            >
              {discarding ? t('designer.agent.proposal.discarding') : t('designer.agent.proposal.discard')}
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button disabled={applied || applying || discarding || changeCount === 0} onClick={onApply}>
            {applied
              ? t('designer.agent.proposal.applied')
              : applying
                ? t('designer.agent.proposal.applying')
                : tagOperations.length > 0 ||
                    screenOperations.length > 0 ||
                    glossaryOperations.length > 0 ||
                    screenDesigns.length > 0
                  ? t('designer.agent.proposal.applyWithTags', { count: changeCount })
                  : t('designer.agent.proposal.apply', { count: proposal.operations.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const TAG_PREVIEW_LIMIT = 200

/** Glossary terms of a translation: counts, then the terms on demand. */
function GlossaryOperationList({ operations }: { operations: AgentGlossaryOperation[] }) {
  const { t } = useTranslation()
  const added = operations.filter((operation) => operation.isNew).length
  return (
    <details className="rounded-md border border-border p-2 text-xs">
      <summary className="cursor-pointer select-none font-medium">
        {t('designer.agent.proposal.glossaryTitle')} ·{' '}
        {t('designer.agent.proposal.glossarySummary', { added, completed: operations.length - added })}
      </summary>
      <ul className="mt-1 max-h-40 overflow-auto">
        {operations.slice(0, TAG_PREVIEW_LIMIT).map((operation) => (
          <li key={operation.key} className="truncate">
            <span className={operation.isNew ? 'text-success' : 'text-muted-foreground'}>{`{t.${operation.key}}`}</span>{' '}
            {Object.entries(operation.texts)
              .map(([locale, text]) => `${locale}: ${text}`)
              .join(' · ')}
          </li>
        ))}
        {operations.length > TAG_PREVIEW_LIMIT && <li>… +{operations.length - TAG_PREVIEW_LIMIT}</li>}
      </ul>
    </details>
  )
}

/** Tag changes of a proposal, before → after. */
function TagOperationList({
  operations,
  counts,
}: {
  operations: AgentTagOperation[]
  counts: { created: number; updated: number; deleted: number }
}) {
  const { t } = useTranslation()
  const label = (operation: AgentTagOperation) =>
    operation.type === 'CREATE_TAG'
      ? t('designer.agent.proposal.tagCreate')
      : operation.type === 'UPDATE_TAG'
        ? t('designer.agent.proposal.tagUpdate')
        : t('designer.agent.proposal.tagDelete')
  const detail = (operation: AgentTagOperation) => {
    if (operation.type === 'CREATE_TAG')
      return `${operation.tag.name} — ${operation.tag.dataType}${operation.tag.unit ? `, ${operation.tag.unit}` : ''} (${operation.tag.address})`
    if (operation.type === 'DELETE_TAG') return operation.name ?? operation.tagId
    const changes = Object.entries(operation.patch)
      .filter(([key]) => key !== 'metadata')
      .map(([key, value]) => `${key}: ${String(value)}`)
    if (operation.patch.metadata && 'group' in operation.patch.metadata)
      changes.push(`group: ${String(operation.patch.metadata.group)}`)
    return `${operation.name ?? operation.tagId} → ${changes.join(', ')}`
  }
  return (
    <section className="rounded-md border border-border p-2 text-xs">
      <p className="font-medium">
        {t('designer.agent.proposal.tagTitle')} · {t('designer.agent.proposal.tagSummary', counts)}
      </p>
      {counts.deleted > 0 && <p className="mt-1 text-warning">{t('designer.agent.proposal.tagDeleteWarning')}</p>}
      <ul className="mt-1 max-h-32 overflow-auto">
        {operations.slice(0, TAG_PREVIEW_LIMIT).map((operation) => (
          <li key={`${operation.type}-${operation.tagId}`} className="truncate">
            <span
              className={
                operation.type === 'DELETE_TAG'
                  ? 'text-destructive'
                  : operation.type === 'CREATE_TAG'
                    ? 'text-success'
                    : 'text-muted-foreground'
              }
            >
              {label(operation)}
            </span>{' '}
            {detail(operation)}
          </li>
        ))}
        {operations.length > TAG_PREVIEW_LIMIT && <li>… +{operations.length - TAG_PREVIEW_LIMIT}</li>}
      </ul>
    </section>
  )
}
