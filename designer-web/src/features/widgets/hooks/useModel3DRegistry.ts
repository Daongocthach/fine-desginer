import { createContext, useContext } from 'react'
import type { Model3DRuntimeRegistry } from '../utils/model-3d-runtime-registry'

export const Model3DRegistryContext = createContext<Model3DRuntimeRegistry | null>(null)

export function useModel3DRegistry(): Model3DRuntimeRegistry | null {
  return useContext(Model3DRegistryContext)
}
