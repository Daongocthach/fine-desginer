import { create } from 'zustand'

/**
 * The script whose "where used" list is open in the code tab (one at a time).
 * Kept outside the component so opening a usage keeps the list open.
 */
interface CodeUsageExpandedState {
  expandedId: string | null
  toggle: (assetId: string) => void
}

export const useCodeUsageExpanded = create<CodeUsageExpandedState>((set) => ({
  expandedId: null,
  toggle: (assetId) => set(({ expandedId }) => ({ expandedId: expandedId === assetId ? null : assetId })),
}))
