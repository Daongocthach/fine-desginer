import { ArrowLeft, History } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { SidebarAddButton, SidebarPanelTitle } from '@/common/components/ui/sidebar-panel'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

interface AgentPanelHeaderProps {
  canEdit: boolean
  view: 'chat' | 'list'
  hasUnread: boolean
  title: string
  otherBusyCount: number
  onViewChange: (view: 'chat' | 'list') => void
  onNewChat: () => void
}

export function AgentPanelHeader({
  canEdit,
  view,
  hasUnread,
  title,
  otherBusyCount,
  onViewChange,
  onNewChat,
}: AgentPanelHeaderProps) {
  const { t } = useTranslation()
  return (
    <div className="shrink-0">
      <div className="flex min-h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <SidebarPanelTitle>{t('designer.sidebar.menu.agent')}</SidebarPanelTitle>
        {canEdit && <SidebarAddButton label={t('designer.agent.conversations.startNewChat')} onClick={onNewChat} />}
      </div>
      {canEdit && (
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border/70 px-2">
          <SimpleTooltip
            content={
              view === 'list'
                ? t('designer.agent.conversations.backToChat')
                : t('designer.agent.conversations.showHistory')
            }
          >
            <Toggle
              size="xs"
              className="relative size-7 p-0 data-[state=on]:bg-secondary data-[state=on]:text-secondary-foreground"
              pressed={view === 'list'}
              onPressedChange={(pressed) => onViewChange(pressed ? 'list' : 'chat')}
              aria-label={
                view === 'list'
                  ? t('designer.agent.conversations.backToChat')
                  : t('designer.agent.conversations.showHistory')
              }
            >
              {view === 'list' ? <ArrowLeft size={14} /> : <History size={14} />}
              {view === 'chat' && hasUnread && (
                <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
              )}
            </Toggle>
          </SimpleTooltip>
          <SimpleTooltip content={title}>
            <p className="min-w-0 flex-1 truncate text-2xs font-medium">
              {view === 'list' ? t('designer.agent.conversations.history') : title}
            </p>
          </SimpleTooltip>
          {otherBusyCount > 0 && (
            <Badge variant="primary" className="shrink-0">
              {t('designer.agent.conversations.runningCount', { count: otherBusyCount })}
            </Badge>
          )}
        </div>
      )}
    </div>
  )
}
