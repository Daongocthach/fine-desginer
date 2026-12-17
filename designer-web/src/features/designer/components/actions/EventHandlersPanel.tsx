import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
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
import type { Model3DTargetOption } from './event-action-meta.utils'

const WRITABLE_ACCESS = new Set(['WRITE', 'READ_WRITE'])

/**
 * Events of a screen (SCREEN_OPEN, SCREEN_CLOSE, TIMER). Edits are a draft
 * saved as a whole shortly after the last change (and when the panel goes
 * away), so a chain is never stored half reordered.
 */
export function EventHandlersPanel({
  projectId,
  screenId,
  canEdit = true,
  popups = [],
  model3DWidgets = [],
  onOpenCode,
}: {
  projectId: string
  screenId: string
  canEdit?: boolean
  /** Popups of the screen (OPEN_POPUP targets). */
  popups?: ReadonlyArray<{ id: string; name: string }>
  /** MODEL_3D widgets on the screen (FOCUS_3D targets). */
  model3DWidgets?: readonly Model3DTargetOption[]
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
      key={screenId}
      projectId={projectId}
      screenId={screenId}
      initial={handlers}
      version={query.dataUpdatedAt}
      canEdit={canEdit}
      popups={popups}
      model3DWidgets={model3DWidgets}
      onOpenCode={onOpenCode}
    />
  )
}

/** Quiet time after the last edit before the screen events are saved. */
const AUTOSAVE_DELAY_MS = 800

function HandlersDraft({
  projectId,
  screenId,
  initial,
  version,
  canEdit,
  popups,
  model3DWidgets,
  onOpenCode,
}: {
  projectId: string
  screenId: string
  initial: EventHandler[]
  /** When the server copy last changed (a save, another editor). */
  version: number
  canEdit: boolean
  popups: ReadonlyArray<{ id: string; name: string }>
  model3DWidgets: readonly Model3DTargetOption[]
  onOpenCode?: (assetId?: string) => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<WidgetAction[]>(initial)
  const [dirty, setDirty] = useState(false)
  // A newer server copy replaces the draft unless there are edits still to save.
  const [seenVersion, setSeenVersion] = useState(version)
  if (version !== seenVersion) {
    setSeenVersion(version)
    if (!dirty) setDraft(initial)
  }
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

  // Edits are saved a moment after the last change, like the rest of the designer.
  const pendingRef = useRef<WidgetAction[] | null>(null)
  const saveRef = useRef<(actions: WidgetAction[], quiet: boolean) => void>(() => undefined)
  useEffect(() => {
    saveRef.current = (actions, quiet) => {
      save.mutate(
        { screenId, handlers: toInputs(actions) },
        {
          onSuccess: () => {
            if (pendingRef.current !== actions) return
            pendingRef.current = null
            if (!quiet) setDirty(false)
          },
          onError: (error) => toast.error(getErrorMessage(error, t('scripts.handlers.saveError'))),
        },
      )
    }
  })
  useEffect(() => {
    if (!dirty || !canEdit) return
    const timer = setTimeout(() => {
      if (pendingRef.current) saveRef.current(pendingRef.current, false)
    }, AUTOSAVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [draft, dirty, canEdit])
  // Edits not saved yet when the panel goes away (a widget gets selected, another screen opens).
  useEffect(
    () => () => {
      if (pendingRef.current && canEdit) saveRef.current(pendingRef.current, true)
    },
    [canEdit],
  )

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
        disabled={!canEdit}
        pages={pages}
        popups={popups}
        scripts={scripts}
        tags={tags}
        writableTags={writableTags}
        onOpenCode={onOpenCode}
        languages={languagesQuery.data}
        model3DWidgets={model3DWidgets}
      />
      {save.error && (
        <p role="alert" className="text-xs text-destructive">
          {getErrorMessage(save.error, t('scripts.handlers.saveError'))}
        </p>
      )}
      {(dirty || save.isPending) && (
        <p role="status" className="text-right text-2xs text-muted-foreground">
          {t('common.saving')}
        </p>
      )}
    </div>
  )
}
