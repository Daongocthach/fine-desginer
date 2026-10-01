import { createContext, useContext, useState } from 'react'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { DesignerWidget } from '@/features/widgets/types'
import { boundTagIds } from '@/features/widgets/utils/binding-values.utils'
import { useDesignerStore, type DesignerStore } from '../stores/designer.store'

export type SimulatorStatus = 'idle' | 'loading' | 'connected' | 'error'

export const NO_SIMULATOR_VALUES: TagValueSnapshot = {}

/**
 * Live values and status of the designer simulator. Kept in contexts that only
 * the consumers read (canvas, data tab, header), so a pushed value does not
 * re-render the whole editor. See `DesignerSimulatorProvider`.
 */
export const SimulatorValuesContext = createContext<TagValueSnapshot>(NO_SIMULATOR_VALUES)
export const SimulatorStatusContext = createContext<SimulatorStatus>('idle')

export function useSimulatorTagValues(): TagValueSnapshot {
  return useContext(SimulatorValuesContext)
}

export function useSimulatorStatus(): SimulatorStatus {
  return useContext(SimulatorStatusContext)
}

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index])
}

/**
 * A selector of the tags the document reads, returning the previous array while
 * the tag set is unchanged. Moving or restyling widgets then neither re-renders
 * the subscriber nor changes the live subscription.
 */
export function createBoundTagIdsSelector(): (state: Pick<DesignerStore, 'widgets'>) => string[] {
  let lastWidgets: readonly DesignerWidget[] | undefined
  let last: string[] = []
  return (state) => {
    if (state.widgets === lastWidgets) return last
    lastWidgets = state.widgets
    const next = boundTagIds(state.widgets)
    if (!sameIds(next, last)) last = next
    return last
  }
}

/** Sorted IDs of the tags bound (read) by widgets of the open document. */
export function useBoundTagIds(): string[] {
  const [selector] = useState(createBoundTagIdsSelector)
  return useDesignerStore(selector)
}
