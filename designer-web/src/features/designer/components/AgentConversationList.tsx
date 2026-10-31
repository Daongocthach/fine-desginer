import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MessageSquare, Plus, Trash2 } from 'lucide-react'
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
import { Button } from '@/common/components/ui/button'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { formatRelativeTime } from '@/utils/date.utils'
import { cn } from '@/utils/cn'
import type { AgentConversation } from '../types'

interface AgentConversationListProps {
  conversations: AgentConversation[]
  loading: boolean
  error?: string
  selectedId: string | null
  /** Conversations with a request running or queued in this tab. */
  busyIds: ReadonlySet<string>
  unreadIds: ReadonlySet<string>
  now: number
  canEdit: boolean
  deleting: boolean
  onSelect: (conversationId: string) => void
  onNew: () => void
  onDelete: (conversationId: string) => Promise<void>
}

/** Chats of the current user on the screen; each keeps its own history and can run in parallel. */
export function AgentConversationList({
  conversations,
  loading,
  error,
  selectedId,
  busyIds,
  unreadIds,
  now,
  canEdit,
  deleting,
  onSelect,
  onNew,
  onDelete,
}: AgentConversationListProps) {
  const { t, i18n } = useTranslation()
  const [pendingDelete, setPendingDelete] = useState<AgentConversation>()
  const titleOf = (conversation: AgentConversation) => conversation.title || t('designer.agent.conversations.untitled')

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <h3 className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t('designer.agent.conversations.history')}
        </h3>
        <Button type="button" variant="outline" size="sm" className="h-7 gap-1 px-2 text-3xs" onClick={onNew}>
          <Plus size={12} aria-hidden="true" /> {t('designer.agent.conversations.newChat')}
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {loading ? (
          <p role="status" className="flex items-center gap-2 px-2 py-4 text-xs text-muted-foreground">
            <Spinner className="size-3.5" /> {t('designer.agent.loading')}
          </p>
        ) : error ? (
          <p role="alert" className="px-2 py-4 text-xs text-destructive">
            {error}
          </p>
        ) : conversations.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-muted-foreground">
            {t('designer.agent.conversations.empty')}
          </p>
        ) : (
          <ul className="space-y-1" aria-label={t('designer.agent.conversations.history')}>
            {conversations.map((conversation) => {
              const busy = busyIds.has(conversation.id) || conversation.running
              const unread = unreadIds.has(conversation.id)
              const selected = conversation.id === selectedId
              return (
                <li key={conversation.id} className="group relative">
                  <Button
                    type="button"
                    variant="ghost"
                    className={cn(
                      'h-auto w-full justify-start gap-2 px-2.5 py-2 pr-9 text-left font-normal',
                      selected && 'bg-primary/10 hover:bg-primary/15',
                    )}
                    aria-current={selected ? 'true' : undefined}
                    onClick={() => onSelect(conversation.id)}
                  >
                    <MessageSquare
                      size={14}
                      className="mt-0.5 shrink-0 self-start text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className={cn('block truncate text-xs', unread ? 'font-semibold' : 'font-medium')}>
                        {titleOf(conversation)}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-3xs text-muted-foreground">
                        {busy && (
                          <span className="inline-flex items-center gap-1 text-primary">
                            <Spinner className="size-2.5" />
                            {t('designer.agent.conversations.running')}
                          </span>
                        )}
                        {unread && !busy && (
                          <span className="inline-flex items-center gap-1 text-primary">
                            <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                            {t('designer.agent.conversations.unread')}
                          </span>
                        )}
                        <span>{formatRelativeTime(conversation.updatedAt, i18n.language, now)}</span>
                      </span>
                    </span>
                  </Button>
                  {canEdit && (
                    <SimpleTooltip content={t('designer.agent.conversations.delete', { title: titleOf(conversation) })}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        className="absolute right-1.5 top-1/2 h-6 w-6 -translate-y-1/2 text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100"
                        onClick={() => setPendingDelete(conversation)}
                        aria-label={t('designer.agent.conversations.delete', { title: titleOf(conversation) })}
                      >
                        <Trash2 size={12} />
                      </Button>
                    </SimpleTooltip>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <AlertDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open && !deleting) setPendingDelete(undefined)
        }}
      >
        <AlertDialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('designer.agent.conversations.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('designer.agent.conversations.deleteDescription', {
                title: pendingDelete ? titleOf(pendingDelete) : '',
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="border-destructive/20 bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault()
                if (!pendingDelete) return
                void onDelete(pendingDelete.id).then(() => setPendingDelete(undefined))
              }}
            >
              {deleting ? t('designer.agent.conversations.deleting') : t('designer.agent.conversations.deleteConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
