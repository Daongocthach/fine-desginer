import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, Save } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import { useEventHandlers, useReplaceEventHandlers } from '@/features/event-handlers/hooks'
import type { EventHandler, EventHandlerInput } from '@/features/event-handlers/types'
import { useProjectCode } from '@/features/project-code/hooks/useProjectCode'
import { useProjectScreens } from '@/features/screens/hooks'
import { useProjectTags } from '@/features/tags/hooks'
import type { WidgetAction } from '@/features/widgets/types'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import { PROJECT_EVENTS, SCREEN_EVENTS } from '@/features/widgets/utils/event-actions.utils'
import { getErrorMessage } from '@/services/api'
import { EventActionsEditor } from './EventActionsEditor'

const WRITABLE_ACCESS = new Set(['WRITE', 'READ_WRITE'])

/**
 * Events of a screen (`screenId`: SCREEN_OPEN, SCREEN_CLOSE, TIMER) or of the
 * project (`screenId` null: RUNTIME_START, TAG_CHANGE). Edits are a draft
 * saved together, so a chain is never stored half reordered.
 */
export function EventHandlersPanel({
  projectId,
  screenId,
  canEdit = true,
  popups = [],
  onOpenCode,
}: {
  projectId: string
  screenId: string | null
  canEdit?: boolean
  /** Popups of the screen (OPEN_POPUP targets). */
  popups?: ReadonlyArray<{ id: string; name: string }>
  onOpenCode?: (assetId?: string) => void
}) {
  const { t } = useTranslation()
  const query = useEventHandlers(projectId)
  const handlers = useMemo(
    () => (query.data ?? []).filter((handler) => (handler.screenId ?? null) === screenId),
    [query.data, screenId],
  )
  if (query.isPending)
    return (
      <p role="status" className="text-xs text-muted-foreground">
        {t('scripts.handlers.loading')}
      </p>
    )
  if (query.error)
    return (
      <p role="alert" className="text-xs text-destructive">
        {getErrorMessage(query.error, t('scripts.handlers.loadError'))}
      </p>
    )
  return (
    <HandlersDraft
      // A new server state (save, another editor) restarts the draft.
      key={`${screenId ?? 'project'}:${query.dataUpdatedAt}`}
      projectId={projectId}
      screenId={screenId}
      initial={handlers}
      canEdit={canEdit}
      popups={popups}
      onOpenCode={onOpenCode}
    />
  )
}

function HandlersDraft({
  projectId,
  screenId,
  initial,
  canEdit,
  popups,
  onOpenCode,
}: {
  projectId: string
  screenId: string | null
  initial: EventHandler[]
  canEdit: boolean
  popups: ReadonlyArray<{ id: string; name: string }>
  onOpenCode?: (assetId?: string) => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<WidgetAction[]>(initial)
  const [dirty, setDirty] = useState(false)
  const save = useReplaceEventHandlers(projectId)
  const screensQuery = useProjectScreens(projectId)
  const tagsQuery = useProjectTags(projectId)
  const codeQuery = useProjectCode(projectId)
  const pages = (screensQuery.data ?? [])
    .filter((screen) => screen.type === 'PAGE')
    .map(({ id, name }) => ({ id, name }))
  const tags = (tagsQuery.data ?? []).filter((tag) => tagBelongsToProject(tag, projectId))
  const writableTags = tags.filter((tag) => WRITABLE_ACCESS.has((tag.access ?? '').toUpperCase()))
  const scripts = (codeQuery.data ?? []).filter((item) => item.kind === 'SCRIPT')

  async function submit() {
    const handlers: EventHandlerInput[] = draft
      .filter((action) => action.event && (action.action || action.type))
      .map((action) => ({
        ...(action.id && /^[0-9a-f-]{36}$/i.test(action.id) ? { id: action.id } : {}),
        event: String(action.event),
        action: String(action.action ?? action.type),
        ...(action.target ? { target: action.target } : {}),
        config: action.config ?? {},
        sortOrder: action.sortOrder,
      }))
    try {
      await save.mutateAsync({ screenId, handlers })
      toast.success(t('scripts.handlers.saved'))
    } catch {
      /* Shown below */
    }
  }

  return (
    <div className="space-y-3">
      {screenId === null && (
        <p className="flex gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-800 dark:text-amber-200">
          <AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          {t('scripts.handlers.projectWarning')}
        </p>
      )}
      <EventActionsEditor
        actions={draft}
        events={screenId ? SCREEN_EVENTS : PROJECT_EVENTS}
        onChange={(next) => {
          setDraft(next)
          setDirty(true)
        }}
        disabled={!canEdit || save.isPending}
        pages={pages}
        popups={popups}
        scripts={scripts}
        tags={tags}
        writableTags={writableTags}
        onOpenCode={onOpenCode}
      />
      {save.error && (
        <p role="alert" className="text-xs text-destructive">
          {getErrorMessage(save.error, t('scripts.handlers.saveError'))}
        </p>
      )}
      <div className="flex items-center justify-end gap-2">
        {dirty && <span className="text-[11px] text-muted-foreground">{t('scripts.handlers.unsaved')}</span>}
        <Button type="button" size="sm" disabled={!canEdit || !dirty || save.isPending} onClick={() => void submit()}>
          <Save size={14} />
          {save.isPending ? t('common.saving') : t('scripts.handlers.save')}
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground">{t('scripts.actions.runtimeOnlyHint')}</p>
    </div>
  )
}
