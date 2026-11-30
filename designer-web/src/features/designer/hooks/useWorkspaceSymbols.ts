import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { DesignerTag } from '@/features/widgets/types/widget.types'
import { SYMBOL_PALETTE_TYPE, type DesignerPaletteItem } from '../constants/palette.constants'
import type { TemplateBindingRequest } from '../components/TemplateBindingDialog'
import { useDesignerStoreApi } from '../stores/designer.store'
import { instantiateLinkedSymbol, stripSymbolLinks } from '../utils/linked-symbol.utils'
import { snapValue } from '../utils/precision.utils'
import { parseSymbolDefinition, slotsOf, type SymbolDefinition, type TemplateSlot } from '../utils/symbol.utils'
import { useDeleteProjectSymbol, useProjectSymbols } from './useProjectSymbols'

export type PendingSymbolInsert = TemplateBindingRequest & { place: (slotTags: Record<string, string>) => void }
export interface TagArrayState {
  open: boolean
  template: { name: string; definition: SymbolDefinition } | null
}

/**
 * Saved project components in the editor: their palette entries, inserting one (asking for its
 * tags first when it has tag slots), repeat-for-tags and delete. Dialog state is returned for
 * `WorkspaceSymbolDialogs`.
 */
export function useWorkspaceSymbols(
  projectId: string | undefined,
  tags: ReadonlyArray<Pick<DesignerTag, 'id' | 'name'>> | undefined,
) {
  const { t } = useTranslation()
  const store = useDesignerStoreApi()
  const symbolsQuery = useProjectSymbols(projectId)
  const deleteSymbol = useDeleteProjectSymbol(projectId)
  const [tagArray, setTagArray] = useState<TagArrayState>({ open: false, template: null })
  const [symbolToDelete, setSymbolToDelete] = useState<{ id: string; name: string } | null>(null)
  // Template waiting for its tags (binding dialog); `place` inserts it with the chosen tags.
  const [pendingInsert, setPendingInsert] = useState<PendingSymbolInsert | null>(null)

  const symbols = useMemo(
    () =>
      (symbolsQuery.data ?? []).flatMap((symbol) => {
        const definition = stripSymbolLinks(parseSymbolDefinition(symbol.definition))
        return definition ? [{ symbol, definition }] : []
      }),
    [symbolsQuery.data],
  )
  const symbolItems = useMemo<DesignerPaletteItem[]>(
    () =>
      symbols.map(({ symbol, definition }) => ({
        type: SYMBOL_PALETTE_TYPE,
        symbolId: symbol.id,
        label: symbol.name,
        category: 'components',
        description:
          [symbol.category, symbol.description].filter(Boolean).join(' · ') ||
          t('designer.symbols.widgetCount', { count: definition.widgets.length }),
        defaultSize: { width: definition.width, height: definition.height },
      })),
    [symbols, t],
  )

  /**
   * Inserts a template right away when it has no tag slots (or the project no
   * tags); otherwise asks for its tags first (`TemplateBindingDialog`).
   */
  const requestInsert = useCallback(
    (name: string, slots: TemplateSlot[], slotPrefix: string, place: (slotTags: Record<string, string>) => void) => {
      if (slots.length === 0 || !tags?.length) {
        place({})
        return
      }
      setPendingInsert({ name, slots, slotPrefix, place })
    },
    [tags],
  )

  /** Inserts a saved component centered on `at` (screen pixels). */
  const insertSymbol = useCallback(
    (symbolId: string, at: { x: number; y: number }) => {
      const entry = symbols.find((item) => item.symbol.id === symbolId)
      const state = store.getState()
      if (!entry || !state.screen) return
      const { definition } = entry
      const x = Math.max(0, Math.min(state.screen.width - definition.width, at.x - definition.width / 2))
      const y = Math.max(0, Math.min(state.screen.height - definition.height, at.y - definition.height / 2))
      const snap = (value: number) => snapValue(value, state.snapToGrid, state.gridSize)
      const screenId = state.screen.id
      const place = (slotTags: Record<string, string>) => {
        const current = store.getState()
        const baseZ = Math.max(0, ...current.widgets.map((widget) => widget.zIndex)) + 1
        // Copies stay linked to their component (see `linked-symbol.utils`).
        const created = instantiateLinkedSymbol(
          definition,
          { x: snap(x), y: snap(y) },
          screenId,
          baseZ,
          { slotTags },
          { symbolId: entry.symbol.id, revision: entry.symbol.revision },
        )
        current.actions.applyChanges({
          add: created,
          select: created
            .filter((widget) => !widget.parentWidgetId)
            .flatMap((widget) => (widget.id ? [widget.id] : [])),
        })
      }
      const { slots, slotPrefix } = slotsOf(definition, tags ?? [])
      requestInsert(entry.symbol.name, slots, slotPrefix, place)
    },
    [requestInsert, store, symbols, tags],
  )

  const handleSymbolAction = useCallback(
    (symbolId: string, action: 'repeat' | 'delete') => {
      const entry = symbols.find((item) => item.symbol.id === symbolId)
      if (!entry) return
      if (action === 'repeat')
        setTagArray({ open: true, template: { name: entry.symbol.name, definition: entry.definition } })
      else setSymbolToDelete({ id: entry.symbol.id, name: entry.symbol.name })
    },
    [symbols],
  )

  const openTagArray = useCallback(() => setTagArray({ open: true, template: null }), [])

  return {
    symbolItems,
    insertSymbol,
    handleSymbolAction,
    openTagArray,
    dialogs: {
      tagArray,
      setTagArray,
      symbolToDelete,
      setSymbolToDelete,
      pendingInsert,
      setPendingInsert,
      deleteSymbol,
    },
  }
}

export type WorkspaceSymbolDialogState = ReturnType<typeof useWorkspaceSymbols>['dialogs']
