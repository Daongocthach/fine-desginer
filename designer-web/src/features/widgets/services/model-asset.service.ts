import { api } from '@/services/api'
import type { Model3DQuality, ModelAsset } from '../types'

/**
 * Uploads a 3D model to the project's assets. GLB/STL/OBJ are stored as they
 * are; STEP/IGES/BREP are converted to GLB first, so the response can take a while.
 */
export function uploadModelAsset(projectId: string, file: File, quality: Model3DQuality = 'medium') {
  const body = new FormData()
  body.append('model', file)
  body.append('quality', quality)
  return api.post<ModelAsset>(`/projects/${encodeURIComponent(projectId)}/assets/models`, body)
}
