import { useTranslation } from 'react-i18next'
import type { AgentProposal } from '@/features/designer/types'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { Button } from '@/common/components/ui/button'
import { WidgetRenderer } from '@/features/widgets/components/WidgetRenderer'
import { normalizeWidget } from '@/features/widgets/utils/widget-model.utils'
import type { DesignerScreen } from '@/features/designer/types'

export function AgentProposalDialog({
  proposal,
  screen,
  applying,
  applied = false,
  onApply,
  onClose,
}: {
  proposal: AgentProposal
  screen: DesignerScreen
  applying: boolean
  /** Already applied from the history: shown for review only. */
  applied?: boolean
  onApply: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const design = proposal.normalizedProposal.design
  const next = design.widgets.map((widget) =>
    normalizeWidget({
      ...widget,
      bindings: widget.bindings?.map((binding) => ({ ...binding })),
      actions: widget.actions?.map((action) => ({ ...action })),
    }),
  )
  const added = proposal.operations.filter((operation) => operation.type === 'ADD_WIDGET').length
  const updated = proposal.operations.filter((operation) => operation.type === 'UPDATE_WIDGET').length
  const removed = proposal.operations.filter((operation) => operation.type === 'REMOVE_WIDGET').length
  const screenUpdated = proposal.operations.some((operation) => operation.type === 'UPDATE_SCREEN')
  const summaryValues = { total: proposal.operations.length, added, updated, removed, model: proposal.model }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-5xl flex-col rounded-md">
        <DialogHeader>
          <DialogTitle>{t('designer.agent.proposal.title')}</DialogTitle>
          <DialogDescription>{proposal.normalizedProposal.assistantMessage}</DialogDescription>
        </DialogHeader>
        <p className="text-sm">
          {screenUpdated
            ? t('designer.agent.proposal.summaryWithScreen', summaryValues)
            : t('designer.agent.proposal.summary', summaryValues)}
        </p>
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
          <ul className="max-h-24 overflow-auto text-xs text-amber-700 dark:text-amber-300">
            {proposal.warnings.map((warning, index) => (
              <li key={index}>{warning}</li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">{t('designer.agent.proposal.note')}</p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button disabled={applied || applying || proposal.operations.length === 0} onClick={onApply}>
            {applied
              ? t('designer.agent.proposal.applied')
              : applying
                ? t('designer.agent.proposal.applying')
                : t('designer.agent.proposal.apply', { count: proposal.operations.length })}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
