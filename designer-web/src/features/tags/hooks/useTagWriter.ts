import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { toast, toastError } from '@/common/components/ui/sonner'
import type { TagWriteValue } from '@/features/widgets/types'
import { getErrorMessage } from '@/services/api'
import type { TagValueConsumer } from '../types'
import { useWriteTagValue } from './useTags'

/**
 * Tag writer of preview widgets: writes the value and reports the result with
 * a toast. `consumer` follows the page (runtime or designer preview), so the
 * server applies the same connection rule as for reading. Resolves true on
 * success and false on failure; never rejects.
 */
export function useTagWriter(projectId: string | undefined, consumer: TagValueConsumer) {
  const { t } = useTranslation()
  const { mutateAsync } = useWriteTagValue(projectId)
  return useCallback(
    async (tagId: string, value: TagWriteValue): Promise<boolean> => {
      if (!projectId) return false
      try {
        await mutateAsync({ tagId, value, consumer })
        toast.success(t('liveData.writeSuccess', { value: String(value) }))
        return true
      } catch (error) {
        toastError(getErrorMessage(error, t('liveData.writeFailed')))
        return false
      }
    },
    [consumer, mutateAsync, projectId, t],
  )
}
