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

export type ForcedTagValue = number | boolean | string

/**
 * Values forced by hand while the simulator runs, so animations and value
 * rules can be checked without a PLC. They only exist in this editor and are
 * never written to the device.
 */
export interface SimulatorOverrides {
  values: Readonly<Record<string, ForcedTagValue>>
  setValue: (tagId: string, value: ForcedTagValue | undefined) => void
  clear: () => void
}

const NO_OVERRIDES: SimulatorOverrides = { values: {}, setValue: () => undefined, clear: () => undefined }

export const SimulatorOverridesContext = createContext<SimulatorOverrides>(NO_OVERRIDES)

export function useSimulatorOverrides(): SimulatorOverrides {
  return useContext(SimulatorOverridesContext)
}

/** Live values with the forced values on top (quality "FORCED"). */
export function applyForcedValues(
  values: TagValueSnapshot,
  forced: Readonly<Record<string, ForcedTagValue>>,
  timestamp: string,
): TagValueSnapshot {
  const entries = Object.entries(forced)
  if (entries.length === 0) return values
  const next: TagValueSnapshot = { ...values }
  for (const [tagId, value] of entries)
    next[tagId] = { datasourceId: values[tagId]?.datasourceId ?? '', value, quality: 'FORCED', timestamp }
  return next
}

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
