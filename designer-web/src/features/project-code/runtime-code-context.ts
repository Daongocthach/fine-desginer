import { createContext, useContext } from 'react'
import type { CodeAsset } from './code.types'

export const RuntimeCodeContext = createContext<CodeAsset[] | null>(null)

export function useRuntimeCodeAssets() {
  return useContext(RuntimeCodeContext)
}
