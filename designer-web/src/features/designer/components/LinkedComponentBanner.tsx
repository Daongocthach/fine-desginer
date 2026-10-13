import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Component, RefreshCw, Unlink } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import type { DesignerWidget, WidgetCreateInput } from '@/features/widgets/types'
import { useProjectSymbols } from '../hooks/useProjectSymbols'
import { useDesignerActions, useDesignerStore } from '../stores/designer.store'
import { selectScreen, selectWidgets } from '../stores/designer.selectors'
import {
  detachSymbolInstance,
  outdatedInstances,
  stripSymbolLinks,
  updateLinkedCopiesInProject,
  symbolInstanceOf,
  updateSymbolInstance,
} from '../utils/linked-symbol.utils'
import { parseSymbolDefinition } from '../utils/symbol.utils'

/**
 * Shown above the properties of a widget that belongs to a linked component
 * copy: the component and revision, updating the copy (or every outdated copy
 * on the screen) to the latest revision, and unlinking it.
 */
export function LinkedComponentBanner({ widget, projectId }: { widget: DesignerWidget; projectId?: string }) {
  const { t } = useTranslation()
  const actions = useDesignerActions()
  const widgets = useDesignerStore(selectWidgets)
  const screen = useDesignerStore(selectScreen)
  const ref = symbolInstanceOf(widget)
  const [updatingProject, setUpdatingProject] = useState(false)
  const symbolsQuery = useProjectSymbols(ref ? projectId : undefined)
  const symbols = useMemo(() => symbolsQuery.data ?? [], [symbolsQuery.data])
  const outdated = useMemo(() => (ref ? outdatedInstances(widgets, symbols) : new Map()), [ref, symbols, widgets])
  if (!ref) return null
  const symbol = symbols.find((item) => item.id === ref.symbolId)
  const latest = outdated.get(ref.id)

  const updateProject = async () => {
    const definition = symbol ? stripSymbolLinks(parseSymbolDefinition(symbol.definition)) : null
    if (!symbol || !definition || !projectId) return
    setUpdatingProject(true)
    try {
      const result = await updateLinkedCopiesInProject(
        projectId,
        { id: symbol.id, revision: symbol.revision, definition },
        screen?.id,
      )
      if (result.conflicts.length)
        toast.warning(t('designer.linkedComponent.projectConflicts', { names: result.conflicts.join(', ') }))
      else
        toast.success(t('designer.linkedComponent.projectUpdated', { copies: result.copies, screens: result.screens }))
    } catch {
      toast.error(t('designer.linkedComponent.projectError'))
    } finally {
      setUpdatingProject(false)
    }
  }

  const update = (instanceIds: string[]) => {
    if (!screen) return
    const remove: string[] = []
    const add: WidgetCreateInput[] = []
    let current = widgets
    let count = 0
    for (const instanceId of instanceIds) {
      const instance = current.find((item) => symbolInstanceOf(item)?.id === instanceId)
      const source = symbols.find((item) => item.id === symbolInstanceOf(instance)?.symbolId)
      const definition = source ? stripSymbolLinks(parseSymbolDefinition(source.definition)) : null
      if (!source || !definition) continue
      const changes = updateSymbolInstance(
        current,
        instanceId,
        definition,
        { symbolId: source.id, revision: source.revision },
        screen.id,
      )
      if (!changes) continue
      remove.push(...changes.remove)
      add.push(...changes.add)
      const removed = new Set(changes.remove)
      current = current.filter((item) => !removed.has(item.id))
      count++
    }
    if (!count) return
    actions.applyChanges({ remove, add, select: [widget.id] })
    toast.success(t('designer.linkedComponent.updated', { count }))
  }

  return (
    <div className="flex shrink-0 flex-col gap-2 border-b border-border bg-primary/5 px-3 py-2 text-xs">
      <div className="flex items-center gap-1.5">
        <Component size={13} className="shrink-0 text-primary" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">
          {symbol
            ? t('designer.linkedComponent.instanceOf', { name: symbol.name, revision: ref.revision })
            : t('designer.linkedComponent.missing')}
        </span>
      </div>
      {latest && (
        <p className="text-[11px] text-amber-700 dark:text-amber-300">
          {t('designer.linkedComponent.newer', { revision: latest.latest })}
        </p>
      )}
      <div className="flex flex-wrap gap-1.5">
        {latest && (
          <Button type="button" size="xs" className="gap-1" onClick={() => update([ref.id])}>
            <RefreshCw size={12} aria-hidden="true" />
            {t('designer.linkedComponent.update')}
          </Button>
        )}
        {latest && (
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={updatingProject}
            onClick={() => void updateProject()}
          >
            {t('designer.linkedComponent.updateProject')}
          </Button>
        )}
        {outdated.size > 1 && (
          <Button type="button" size="xs" variant="outline" onClick={() => update([...outdated.keys()])}>
            {t('designer.linkedComponent.updateAll', { count: outdated.size })}
          </Button>
        )}
        <Button
          type="button"
          size="xs"
          variant="ghost"
          className="gap-1"
          onClick={() => actions.applyChanges({ patches: detachSymbolInstance(widgets, ref.id), select: [widget.id] })}
        >
          <Unlink size={12} aria-hidden="true" />
          {t('designer.linkedComponent.detach')}
        </Button>
      </div>
      {latest && <p className="text-[10px] text-muted-foreground">{t('designer.linkedComponent.updateHint')}</p>}
    </div>
  )
}
