import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

/** Uploads an image picked in a hidden file input; keeps the busy flag and the last error. */
export function useImageUpload(onImageUpload?: (file: File) => Promise<string>) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const upload = async (file?: File) => {
    if (!file || !onImageUpload) return
    setUploading(true)
    setError('')
    try {
      await onImageUpload(file)
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : t('designer.properties.uploadImageFailed'))
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }
  return { inputRef, uploading, error, upload }
}
