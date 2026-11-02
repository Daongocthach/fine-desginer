import { useCallback, useEffect, useState } from 'react'

/** A model file shown before upload, with a blob URL that is revoked when replaced or unmounted. */
export function useModelPreviewFile() {
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null)
  const previewUrl = preview?.url

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const open = useCallback((file: File) => setPreview({ file, url: URL.createObjectURL(file) }), [])
  const close = useCallback(() => setPreview(null), [])

  return { preview, open, close }
}
