import type { CSSProperties, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { HeaderControls } from '@/common/components/HeaderControls'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import type { ProjectPresenceUser } from '@/features/designer/types'
import { getAvatarStyle, getInitials } from '@/utils/avatar.utils'
import { onlineUsersWithSelf } from '../utils/presence-client.utils'
import { useSimulatorStatus } from '../hooks/useSimulatorValues'
import { DesignerHeaderActions } from './DesignerHeaderActions'
import { HeaderBreadcrumb, type HeaderSaveTone } from './header/HeaderBreadcrumb'
import { HeaderCollaborators, type HeaderCollaborator } from './header/HeaderCollaborators'
import { HeaderUserMenu } from './header/HeaderUserMenu'

interface DesignerHeaderProps {
  projectName?: string
  screenName?: string
  screenId?: string
  projectId?: string
  publishedAt?: string | null
  runtimePort?: number | null
  /** `conflict`: the screen was saved elsewhere and this copy can no longer be saved. */
  /** `readOnly`: VIEW access, changes are not saved. */
  saveState?: 'idle' | 'dirty' | 'saving' | 'saved' | 'error' | 'conflict' | 'readOnly' | string
  simulatorEnabled?: boolean
  simulatorStatus?: 'idle' | 'loading' | 'connected' | 'error'
  onToggleSimulator?: () => void
  projectStatus?: 'STOPPED' | 'RUNNING'
  projectStatusPending?: boolean
  canControlProject?: boolean
  onToggleProject?: () => void
  canPublish?: boolean
  publishPending?: boolean
  publishDisabled?: boolean
  onPublish?: () => void
  onlineUsers?: ProjectPresenceUser[]
  /** Saves pending edits before the preview opens. */
  onBeforePreview?: () => Promise<unknown> | void
  /** Opens the AI design assistant. */
  /** Centre of the bar: screen size and zoom. */
  canvasControls?: ReactNode
  /** Undo / redo, before the collaborators. */
  history?: ReactNode
}

function useSaveStatus(saveState: string) {
  const { t } = useTranslation()
  if (saveState === 'readOnly') return { tone: 'readOnly' as HeaderSaveTone, label: t('designerHeader.readOnly') }
  if (saveState === 'conflict') return { tone: 'failed' as HeaderSaveTone, label: t('designerHeader.saveConflict') }
  if (saveState === 'error') return { tone: 'failed' as HeaderSaveTone, label: t('designerHeader.saveFailed') }
  if (saveState === 'dirty' || saveState === 'saving') {
    return { tone: 'saving' as HeaderSaveTone, label: t('designerHeader.saving') }
  }
  return { tone: 'saved' as HeaderSaveTone, label: t('designerHeader.saved') }
}

const FIRST_AVATAR_STYLE: CSSProperties = { backgroundColor: 'var(--primary)', color: 'var(--primary-foreground)' }

/** Designer app bar: brand and breadcrumb, canvas size/zoom in the centre, session actions on the right. */
export function DesignerHeader({
  projectName,
  screenName,
  saveState = 'idle',
  simulatorStatus: simulatorStatusProp,
  onlineUsers = [],
  canvasControls,
  history,
  ...props
}: DesignerHeaderProps) {
  // Inside the designer the status comes from DesignerSimulatorProvider.
  const contextSimulatorStatus = useSimulatorStatus()
  const simulatorStatus = simulatorStatusProp ?? contextSimulatorStatus
  const user = useAuthStore(selectCurrentUser)
  const save = useSaveStatus(saveState)
  const collaborators: HeaderCollaborator[] = onlineUsersWithSelf(onlineUsers, user).map((person, index) => {
    const name = person.displayName || person.username
    const initials = getInitials(name)
    const isSelf = person.id === user?.id
    // The first avatar wears the primary colour, like the project list's member stack.
    const avatarStyle = index === 0 ? FIRST_AVATAR_STYLE : getAvatarStyle(initials)
    return { id: person.id, name, initials, role: person.role, isSelf, avatarStyle }
  })

  return (
    <header className="z-30 grid h-14 shrink-0 select-none grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-3 border-b border-border bg-card px-4 pt-[env(safe-area-inset-top,0px)] text-foreground max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-1.5 max-md:px-2">
      <HeaderBreadcrumb projectName={projectName} screenName={screenName} saveTone={save.tone} saveLabel={save.label} />

      <div className="flex justify-center max-md:hidden">{canvasControls}</div>

      <div className="flex min-w-0 items-center justify-end gap-2">
        {history}
        <HeaderCollaborators collaborators={collaborators} />
        <DesignerHeaderActions
          screenId={props.screenId}
          onBeforePreview={props.onBeforePreview}
          simulatorEnabled={props.simulatorEnabled}
          simulatorStatus={simulatorStatus}
          onToggleSimulator={props.onToggleSimulator}
        />
        <div className="max-md:hidden">
          <HeaderControls />
        </div>
        <HeaderUserMenu
          screenId={props.screenId}
          projectId={props.projectId}
          publishedAt={props.publishedAt}
          runtimePort={props.runtimePort}
          projectStatus={props.projectStatus}
          projectStatusPending={props.projectStatusPending}
          canControlProject={props.canControlProject}
          onToggleProject={props.onToggleProject}
          canPublish={props.canPublish}
          publishPending={props.publishPending}
          publishDisabled={props.publishDisabled}
          onPublish={props.onPublish}
          onBeforePreview={props.onBeforePreview}
        />
      </div>
    </header>
  )
}
