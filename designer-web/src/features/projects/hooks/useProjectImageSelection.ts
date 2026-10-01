import { useCallback, useEffect, useState } from 'react'
import { validateProjectImage } from '../utils/project-image.utils'

/** An image picked for upload, with a preview URL that is revoked when replaced or unmounted. */
export function useProjectImageSelection() {
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  /** Translation key of the last rejected file. */
  const [errorKey, setErrorKey] = useState<string | null>(null)

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const select = useCallback((next?: File) => {
    if (!next) return
    const problem = validateProjectImage(next)
    setErrorKey(problem)
    if (problem) return
    setFile(next)
    setPreviewUrl(URL.createObjectURL(next))
  }, [])

  const clear = useCallback(() => {
    setFile(null)
    setPreviewUrl('')
    setErrorKey(null)
  }, [])

  return { file, previewUrl, errorKey, select, clear }
}

export type ProjectImageSelection = ReturnType<typeof useProjectImageSelection>
