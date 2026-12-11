import type { Model3DGeneratedEquipment, Model3DObject } from '@/features/widgets/types'

/** Scene object fields of a generated library component (a `model` at scale 1). */
export function equipmentObject(generated: Model3DGeneratedEquipment): Partial<Model3DObject> {
  return {
    url: generated.url,
    format: 'glb',
    size: [1, 1, 1],
    equipment: { kind: generated.kind, params: generated.params },
    signals: generated.signals,
    ports: generated.ports,
  }
}

/** MIME type of a library tile dragged onto the 3D view. */
export const MODEL3D_COMPONENT_MIME = 'application/x-fine-model3d-component'

/** What a library tile adds: a built-in object kind, or a generated equipment kind. */
export type Model3DLibraryItem = { type: 'object'; kind: 'box' | 'cylinder' | 'sphere' | 'conveyor' } | { type: 'equipment'; kind: string }

export function readLibraryItem(data: string): Model3DLibraryItem | undefined {
  try {
    const item = JSON.parse(data) as Model3DLibraryItem
    if (item.type === 'object' && ['box', 'cylinder', 'sphere', 'conveyor'].includes(item.kind)) return item
    if (item.type === 'equipment' && typeof item.kind === 'string' && /^[a-z][a-z0-9_]{0,39}$/.test(item.kind))
      return item
  } catch {
    return undefined
  }
  return undefined
}
