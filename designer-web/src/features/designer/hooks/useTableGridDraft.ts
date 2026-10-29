import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { DesignerWidget, WidgetBinding, WidgetConfig } from '@/features/widgets/types'
import { tagTableModel, type TagTableModel } from '@/features/widgets/utils/tag-table.utils'
import { createDraftHistory, pushDraft, redoDraft, undoDraft } from '../utils/table-grid-history.utils'
import { resolveGridUpdate } from '../utils/table-grid-editor.utils'
import type { GridDraft, GridUpdate } from '../types/table-grid.types'

/** Draft of the table grid editor with its own undo / redo history. */
export function useTableGridDraft(widget: DesignerWidget) {
  const { t } = useTranslation()
  const [initialDraft] = useState<GridDraft>(() => {
    const stored = tagTableModel(widget.config, t)
    return {
      model: { columns: stored.columns, rows: stored.rows },
      bindings: widget.bindings ?? [],
      cellStyles: widget.config.cellStyles,
      styleDraft: {},
    }
  })
  const [history, setHistory] = useState(() => createDraftHistory(initialDraft))
  const { model, bindings, cellStyles, styleDraft } = history.present
  const initial = useMemo(() => JSON.stringify(initialDraft), [initialDraft])
  const dirty = JSON.stringify(history.present) !== initial
  const canUndo = history.past.length > 0
  const canRedo = history.future.length > 0

  /** Applies an edit to the draft; edits of one `group` in a row merge into one undo step. */
  const updateDraft = (recipe: (draft: GridDraft) => GridDraft, group?: string) => {
    setHistory((current) => pushDraft(current, recipe(current.present), group))
  }
  const setModel = (update: GridUpdate<TagTableModel>, group?: string) =>
    updateDraft((draft) => {
      const next = resolveGridUpdate(update, draft.model)
      return next === draft.model ? draft : { ...draft, model: next }
    }, group)
  const setBindings = (update: GridUpdate<WidgetBinding[]>) =>
    updateDraft((draft) => {
      const next = resolveGridUpdate(update, draft.bindings)
      return next === draft.bindings ? draft : { ...draft, bindings: next }
    })
  const setCellStyles = (next: WidgetConfig['cellStyles'], group?: string) =>
    updateDraft((draft) => ({ ...draft, cellStyles: next }), group)
  const updateConfig = (patch: WidgetConfig, group = `style:${Object.keys(patch).join(',')}`) =>
    updateDraft((draft) => ({ ...draft, styleDraft: { ...draft.styleDraft, ...patch } }), group)
  const undo = () => setHistory(undoDraft)
  const redo = () => setHistory(redoDraft)

  return {
    model,
    bindings,
    cellStyles,
    styleDraft,
    dirty,
    canUndo,
    canRedo,
    updateDraft,
    setModel,
    setBindings,
    setCellStyles,
    updateConfig,
    undo,
    redo,
  }
}

export type TableGridDraft = ReturnType<typeof useTableGridDraft>
