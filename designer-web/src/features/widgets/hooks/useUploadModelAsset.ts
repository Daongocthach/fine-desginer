import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { uploadModelAsset } from '../services/model-asset.service'
import type { Model3DQuality } from '../types'

/**
 * Uploads a 3D model to the project (STEP/IGES/BREP are converted to GLB by the server).
 * `progress` is the share sent (0–1) of a large, chunked upload, otherwise `undefined`.
 */
export function useUploadModelAsset(projectId?: string) {
  const [progress, setProgress] = useState<number>()
  const mutation = useMutation({
    mutationFn: ({ file, quality }: { file: File; quality?: Model3DQuality }) =>
      uploadModelAsset(projectId ?? '', file, quality, setProgress),
    onSettled: () => setProgress(undefined),
  })
  return { ...mutation, progress }
}
