import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { toast } from '@/common/components/ui/sonner'
import { useApplyAgentProposal } from '@/features/designer/hooks/useDesignerAgent'
import type { AgentProposal, AgentProposalResponse } from '@/features/designer/types'
import type { SavedScreenDesign } from '@/features/screens/types'
import { useDesignerActions, useDesignerStoreApi } from '../../stores/designer.store'
import { proposalChangeCount, proposalNeedsReview, waitUntilDocumentClean } from '../../utils/agent-auto-apply.utils'
import type { OpenProposal } from './agent-panel.types'

interface UseAgentProposalApplyOptions {
  screenId: string
  hasScreen: boolean
  canEdit: boolean
  documentReady: boolean
  onApplied: (saved: SavedScreenDesign) => void
  onError: (message: string) => void
}

/** The proposal under review and how proposals are saved: by hand from the dialog, or right away. */
export function useAgentProposalApply({
  screenId,
  hasScreen,
  canEdit,
  documentReady,
  onApplied,
  onError,
}: UseAgentProposalApplyOptions) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const actions = useDesignerActions()
  const store = useDesignerStoreApi()
  const applyProposalMutation = useApplyAgentProposal(screenId)
  const [openProposal, setOpenProposal] = useState<OpenProposal>()

  /**
   * Saves a proposal through the backend and loads the result into the canvas.
   * A proposal of another screen is saved there; the user can open it.
   */
  async function saveProposal(
    proposal: AgentProposal,
    messageId?: string,
    targetScreen?: OpenProposal['targetScreen'],
  ) {
    onError('')
    actions.setDocumentLocked(true)
    try {
      const saved = await applyProposalMutation.mutateAsync({
        targetScreenId: targetScreen?.id,
        baseVersion: proposal.baseVersion,
        operations: proposal.operations,
        tagOperations: proposal.tagOperations?.length ? proposal.tagOperations : undefined,
        screenOperations: proposal.screenOperations?.length ? proposal.screenOperations : undefined,
        glossaryOperations: proposal.glossaryOperations?.length ? proposal.glossaryOperations : undefined,
        screenDesigns: proposal.screenDesigns?.length
          ? proposal.screenDesigns.map(({ screenId: id, operations }) => ({ screenId: id, operations }))
          : undefined,
        messageId,
      })
      if (targetScreen) {
        // The open screen picks up its own changes (if any) from the collaboration channel.
        actions.setDocumentLocked(false)
        toast.success(t('designer.agent.screens.appliedTo', { name: targetScreen.name }), {
          action: { label: t('designer.agent.screens.open'), onClick: () => navigate(`/designer/${targetScreen.id}`) },
        })
      } else onApplied(saved)
      announceOtherScreens(saved.otherScreens, targetScreen?.id)
      return true
    } catch (requestError) {
      actions.setDocumentLocked(false)
      onError(requestError instanceof Error ? requestError.message : t('designer.agent.errors.applyFailed'))
      return false
    }
  }

  async function applyProposal() {
    if (!openProposal || !hasScreen || !canEdit || !documentReady) return
    if (await saveProposal(openProposal.proposal, openProposal.messageId, openProposal.targetScreen))
      setOpenProposal(undefined)
  }

  /** Other screens the proposal changed, with a link to open them. */
  function announceOtherScreens(screens: { id: string; name: string }[] | undefined, skip?: string) {
    const others = (screens ?? []).filter((item) => item.id !== screenId && item.id !== skip)
    if (others.length === 0) return
    toast.info(t('designer.agent.screens.alsoChanged', { names: others.map((item) => item.name).join(', ') }), {
      action: { label: t('designer.agent.screens.open'), onClick: () => navigate(`/designer/${others[0].id}`) },
    })
  }

  /**
   * Applies an AI proposal right away (after pending canvas edits are saved).
   * Returns false when the user should review it instead: it deletes tags,
   * is invalid, or could not be applied.
   */
  async function autoApply(conversationId: string, proposal: AgentProposalResponse) {
    if (!canEdit || !proposal.valid || proposalChangeCount(proposal) === 0) return false
    if (proposalNeedsReview(proposal)) {
      toast.info(t('designer.agent.deleteTagsReview'))
      return false
    }
    // The server merges the proposal into the latest stored design.
    if (!(await waitUntilDocumentClean(store)) || applyProposalMutation.isPending) return false
    if (!(await saveProposal(proposal, proposal.messageId))) return false
    toast.success(t('designer.agent.autoApplied', { count: proposalChangeCount(proposal) }), {
      description: t('designer.agent.autoAppliedHint'),
      action: { label: t('designer.agent.undoChange'), onClick: () => actions.undo() },
      cancel: {
        label: t('designer.agent.viewProposal'),
        onClick: () => setOpenProposal({ proposal, conversationId, messageId: proposal.messageId, applied: true }),
      },
    })
    return true
  }

  return {
    openProposal,
    setOpenProposal,
    applyProposal,
    autoApply,
    isApplying: applyProposalMutation.isPending,
  }
}
