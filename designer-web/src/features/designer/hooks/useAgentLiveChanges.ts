import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import type { DesignerWidget } from '@/features/widgets/types'
import { useStableCallback } from '@/hooks/useStableCallback'
import { useDesignerActions, useDesignerStoreApi } from '../stores/designer.store'
import { isDesignerDocumentClean } from '../utils/design-sync.utils'
import type { ReloadLatestOptions } from './useEditingLocale'

/** Row timestamps (also of bindings and actions) that every save rewrites. */
const ROW_FIELDS = new Set(['createdAt', 'updatedAt'])

/** JSON of a value with sorted object keys, so key order and row metadata do not count as changes. */
function canonical(value: unknown, top = false): string {
  if (Array.isArray(value)) return `[${value.map((item) => canonical(item)).join(',')}]`
  if (value && typeof value === 'object')
    return `{${Object.entries(value)
      .filter(([key, item]) => item !== undefined && !ROW_FIELDS.has(key) && !(top && key === 'props'))
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
      .join(',')}}`
  return JSON.stringify(value) ?? 'null'
}

/** Ids of widgets that `after` adds or changes compared with `before`. */
export function changedWidgetIds(before: readonly DesignerWidget[], after: readonly DesignerWidget[]): string[] {
  const previous = new Map(before.map((widget) => [widget.id, widget]))
  return after
    .filter((widget) => {
      const old = previous.get(widget.id)
      return !old || (old !== widget && canonical(old, true) !== canonical(widget, true))
    })
    .map((widget) => widget.id)
}

/**
 * Shows changes the AI designer or an MCP client stored without review: the
 * stored design is loaded as one undo step, the changed widgets are selected
 * and a toast offers to undo.
 */
export function useAgentLiveChanges(reloadLatest: (options: ReloadLatestOptions) => Promise<boolean>) {
  const { t } = useTranslation()
  const store = useDesignerStoreApi()
  const actions = useDesignerActions()

  /** Selects what changed since `before` and announces it with an undo button (unless `quiet`). */
  const showChanges = useCallback(
    (before: readonly DesignerWidget[], quiet = false) => {
      const changed = changedWidgetIds(before, store.getState().widgets)
      if (changed.length) actions.select(changed)
      if (quiet) return
      toast.success(
        changed.length
          ? t('designer.agent.liveApplied', { count: changed.length })
          : t('designer.agent.liveAppliedScreen'),
        {
          description: t('designer.agent.autoAppliedHint'),
          action: { label: t('designer.agent.undoChange'), onClick: () => actions.undo() },
        },
      )
    },
    [actions, store, t],
  )

  /** For `useDesignerCollaboration`: true when this editor loads the AI version itself. */
  const onAgentSaved = useStableCallback((designVersion: number) => {
    const state = store.getState()
    if (designVersion <= state.serverVersion || !isDesignerDocumentClean(state)) return false
    const before = state.widgets
    void reloadLatest({ ifRevision: state.documentRevision, keepHistory: true }).then((loaded) => {
      if (loaded) showChanges(before)
    })
    return true
  })

  return { onAgentSaved, showChanges }
}
