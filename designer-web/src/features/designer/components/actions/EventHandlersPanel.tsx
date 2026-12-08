import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Save } from 'lucide-react'
import { toast } from '@/common/components/ui/sonner'
import { useEventHandlers, useReplaceEventHandlers } from '@/features/event-handlers/hooks'
import type { EventHandler, EventHandlerInput } from '@/features/event-handlers/types'
import { useProjectCode } from '@/features/project-code/hooks/useProjectCode'
import { useProjectLanguages } from '@/features/projects/hooks'
import { useProjectScreens } from '@/features/screens/hooks'
import { useProjectTags } from '@/features/tags/hooks'
import type { WidgetAction } from '@/features/widgets/types'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import { SCREEN_EVENTS } from '@/features/widgets/utils/event-actions.utils'
import { getErrorMessage } from '@/services/api'
import { EventActionsEditor } from './EventActionsEditor'
import { InspectorButton } from '../inspector/InspectorButtons'

const WRITABLE_ACCESS = new Set(['WRITE', 'READ_WRITE'])

/**
 * Events of a screen (SCREEN_OPEN, SCREEN_CLOSE, TIMER). Edits are a draft
 * saved together, so a chain is never stored half reordered. Leaving the panel
 * with unsaved edits saves them, like the rest of the designer autosaves.
 */
export function EventHandlersPanel({
  projectId,
  screenId,
  canEdit = true,
  popups = [],
  onOpenCode,
}: {
  projectId: string
  screenId: string
  canEdit?: boolean
  /** Popups of the screen (OPEN_POPUP targets). */
  popups?: ReadonlyArray<{ id: string; name: string }>
  onOpenCode?: (assetId?: string) => void
}) {
  const { t } = useTranslation()
  const query = useEventHandlers(projectId)
  const handlers = useMemo(
    () => (query.data ?? []).filter((handler) => handler.screenId === screenId),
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
      key={`${screenId}:${query.dataUpdatedAt}`}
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
  screenId: string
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
  const languagesQuery = useProjectLanguages(projectId)
  const pages = (screensQuery.data ?? [])
    .filter((screen) => screen.type === 'PAGE')
    .map(({ id, name }) => ({ id, name }))
  const tags = (tagsQuery.data ?? []).filter((tag) => tagBelongsToProject(tag, projectId))
  const writableTags = tags.filter((tag) => WRITABLE_ACCESS.has((tag.access ?? '').toUpperCase()))
  const scripts = (codeQuery.data ?? []).filter((item) => item.kind === 'SCRIPT')

  const toInputs = (actions: WidgetAction[]): EventHandlerInput[] =>
    actions
      .filter((action) => action.event && (action.action || action.type))
      .map((action) => ({
        ...(action.id && /^[0-9a-f-]{36}$/i.test(action.id) ? { id: action.id } : {}),
        event: String(action.event),
        action: String(action.action ?? action.type),
        ...(action.target ? { target: action.target } : {}),
        config: action.config ?? {},
        sortOrder: action.sortOrder,
      }))

  // Unsaved edits when the panel goes away (a widget gets selected, another screen opens).
  const pendingRef = useRef<WidgetAction[] | null>(null)
  const saveOnLeave = useRef<(actions: WidgetAction[]) => void>(() => undefined)
  useEffect(() => {
    saveOnLeave.current = (actions) => {
      save.mutate(
        { screenId, handlers: toInputs(actions) },
        {
          onSuccess: () => toast.success(t('scripts.handlers.savedOnLeave')),
          onError: (error) => toast.error(getErrorMessage(error, t('scripts.handlers.saveError'))),
        },
      )
    }
  })
  useEffect(
    () => () => {
      if (pendingRef.current && canEdit) saveOnLeave.current(pendingRef.current)
    },
    [canEdit],
  )

  async function submit() {
    const pending = pendingRef.current
    pendingRef.current = null
    try {
      await save.mutateAsync({ screenId, handlers: toInputs(draft) })
      toast.success(t('scripts.handlers.saved'))
    } catch {
      /* Shown below */
      pendingRef.current = pendingRef.current ?? pending
    }
  }

  return (
    <div className="space-y-3">
      <EventActionsEditor
        actions={draft}
        events={SCREEN_EVENTS}
        onChange={(next) => {
          setDraft(next)
          setDirty(true)
          pendingRef.current = next
        }}
        disabled={!canEdit || save.isPending}
        pages={pages}
        popups={popups}
        scripts={scripts}
        tags={tags}
        writableTags={writableTags}
        onOpenCode={onOpenCode}
        languages={languagesQuery.data}
      />
      {save.error && (
        <p role="alert" className="text-xs text-destructive">
          {getErrorMessage(save.error, t('scripts.handlers.saveError'))}
        </p>
      )}
      <div className="flex items-center justify-end gap-2">
        {dirty && <span className="text-2xs text-muted-foreground">{t('scripts.handlers.unsaved')}</span>}
        <InspectorButton
          tone="primary"
          type="button"
          disabled={!canEdit || !dirty || save.isPending}
          onClick={() => void submit()}
        >
          <Save size={14} />
          {save.isPending ? t('common.saving') : t('scripts.handlers.save')}
        </InspectorButton>
      </div>
    </div>
  )
}
