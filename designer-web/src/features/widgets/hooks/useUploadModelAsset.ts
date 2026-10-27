import { useMutation } from '@tanstack/react-query'
import { uploadModelAsset } from '../services/model-asset.service'
import type { Model3DQuality } from '../types'

/** Uploads a 3D model to the project (STEP/IGES/BREP are converted to GLB by the server). */
export function useUploadModelAsset(projectId?: string) {
  return useMutation({
    mutationFn: ({ file, quality }: { file: File; quality?: Model3DQuality }) =>
      uploadModelAsset(projectId ?? '', file, quality),
  })
}
