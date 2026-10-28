import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bot } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import { useProject } from '@/features/projects/hooks'
import { getErrorMessage } from '@/services/api'
import type { SavedScreenDesign } from '@/features/screens/types'
import { useApplyMcpDraft, useDiscardMcpDraft, useMcpDraft } from '../hooks/useDesignerAgent'
import { useDesignerActions, useDesignerStore } from '../stores/designer.store'
import { AgentProposalDialog } from './AgentProposalDialog'

/**
 * Tells the user that an MCP client (Claude Code, VSCode) left a draft of
 * this screen, and opens it in the proposal dialog to apply or discard.
 */
export function McpDraftNotice({
  screenId,
  onApplied,
}: {
  screenId: string
  onApplied: (saved: SavedScreenDesign) => void
}) {
  const { t } = useTranslation()
  const screen = useDesignerStore((s) => s.screen)
  const documentReady = useDesignerStore((s) => s.saveState === 'idle' || s.saveState === 'saved')
  const actions = useDesignerActions()
  const project = useProject(screen?.projectId)
  const canEdit = !!project.data && project.data.accessPermission !== 'VIEW'
  const draftQuery = useMcpDraft(screenId, canEdit)
  const applyDraft = useApplyMcpDraft(screenId)
  const discardDraft = useDiscardMcpDraft(screenId)
  const [open, setOpen] = useState(false)
  const proposal = draftQuery.data?.proposal
  const draftRevision = draftQuery.data?.draftRevision
  if (!canEdit || !screen || !proposal || draftRevision == null) return null

  const changeCount =
    proposal.operations.length +
    (proposal.tagOperations?.length ?? 0) +
    (proposal.screenOperations?.length ?? 0) +
    (proposal.glossaryOperations?.length ?? 0)

  const apply = async () => {
    if (!documentReady) {
      toast.warning(t('designer.mcpDraft.unsaved'))
      return
    }
    actions.setDocumentLocked(true)
    try {
      onApplied(await applyDraft.mutateAsync({ draftRevision, proposal }))
      setOpen(false)
      toast.success(t('designer.mcpDraft.applied'))
    } catch (error) {
      actions.setDocumentLocked(false)
      toast.error(getErrorMessage(error, t('designer.agent.errors.applyFailed')))
    }
  }

  const discard = async () => {
    try {
      await discardDraft.mutateAsync()
      setOpen(false)
    } catch (error) {
      toast.error(getErrorMessage(error, t('designer.mcpDraft.discardFailed')))
    }
  }

  return (
    <>
      <div
        role="status"
        className="fixed bottom-4 left-1/2 z-40 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-3 rounded-md border border-border bg-card px-3 py-2 text-sm shadow-lg"
      >
        <Bot size={16} className="shrink-0 text-primary" />
        <span className="min-w-0 truncate">{t('designer.mcpDraft.notice', { count: changeCount })}</span>
        <Button size="sm" onClick={() => setOpen(true)}>
          {t('designer.mcpDraft.review')}
        </Button>
      </div>
      {open && (
        <AgentProposalDialog
          proposal={proposal}
          screen={screen}
          title={t('designer.mcpDraft.title')}
          applying={applyDraft.isPending}
          discarding={discardDraft.isPending}
          onApply={() => void apply()}
          onDiscard={() => void discard()}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
