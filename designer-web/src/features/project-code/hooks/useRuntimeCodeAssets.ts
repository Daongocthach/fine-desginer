import { createContext, useContext } from 'react'
import type { CodeAsset } from '../types'

/**
 * Code assets of the published snapshot. Runtime provides them so widgets run
 * the published code instead of loading the current drafts; null elsewhere.
 */
export const RuntimeCodeContext = createContext<CodeAsset[] | null>(null)

export function useRuntimeCodeAssets() {
  return useContext(RuntimeCodeContext)
}
