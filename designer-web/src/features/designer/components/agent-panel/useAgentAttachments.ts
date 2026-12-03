import { useEffect, useRef, useState, type ChangeEvent, type ClipboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { clipboardImageFiles } from '../../utils/agent-document.utils'
import { MAX_ATTACHMENTS, type Attachment } from './agent-panel.types'

interface UseAgentAttachmentsOptions {
  disabled: boolean
  onError: (message: string) => void
}

/** Image attachments of the message box: previews, paste/drop/pick, and release of preview URLs. */
export function useAgentAttachments({ disabled, onError }: UseAgentAttachmentsOptions) {
  const { t } = useTranslation()
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const attachmentsRef = useRef<Attachment[]>([])
  /** Every preview URL created in this panel, released when it unmounts. */
  const objectUrlsRef = useRef(new Set<string>())

  useEffect(() => {
    attachmentsRef.current = attachments
  }, [attachments])

  useEffect(
    () => () => {
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
    },
    [],
  )

  const addFiles = (files: FileList | File[]) => {
    if (disabled) return
    const images = Array.from(files).filter((file) => file.type.startsWith('image/'))
    if (images.length === 0) return
    const room = MAX_ATTACHMENTS - attachmentsRef.current.length
    if (images.length > room) onError(t('designer.agent.imageErrors.tooMany', { count: MAX_ATTACHMENTS }))
    const added = images.slice(0, Math.max(0, room)).map((file) => {
      const previewUrl = URL.createObjectURL(file)
      objectUrlsRef.current.add(previewUrl)
      return { file, previewUrl }
    })
    if (added.length === 0) return
    attachmentsRef.current = [...attachmentsRef.current, ...added]
    setAttachments(attachmentsRef.current)
  }

  /** Images pasted into the message box become attachments; pasted text is kept as usual. */
  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const startIndex = attachmentsRef.current.length
    const pasted = clipboardImageFiles(event.clipboardData, (index) =>
      t('designer.agent.pastedImageName', { index: startIndex + index + 1 }),
    )
    if (pasted.length === 0) return
    event.preventDefault()
    addFiles(pasted)
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) addFiles(event.target.files)
    event.target.value = ''
  }

  const removeAttachment = (index: number) => {
    const target = attachmentsRef.current[index]
    if (target) {
      URL.revokeObjectURL(target.previewUrl)
      objectUrlsRef.current.delete(target.previewUrl)
    }
    attachmentsRef.current = attachmentsRef.current.filter((_, attachmentIndex) => attachmentIndex !== index)
    setAttachments(attachmentsRef.current)
  }

  /** Empties the list without releasing the previews: sent messages still show them. */
  const clearAttachments = () => {
    attachmentsRef.current = []
    setAttachments([])
  }

  return { attachments, addFiles, handlePaste, handleFileChange, removeAttachment, clearAttachments }
}
