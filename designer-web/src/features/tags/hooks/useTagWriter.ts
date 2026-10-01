import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import type { TagValueConsumer } from '../types'
import { useWriteTagValue } from './useTags'

/**
 * Callback for WRITE_TAG widget actions: writes the value and reports the
 * result with a toast. `consumer` follows the page (runtime or designer
 * preview), so the server applies the same connection rule as for reading.
 */
export function useTagWriter(projectId: string | undefined, consumer: TagValueConsumer) {
  const { t } = useTranslation()
  const mutation = useWriteTagValue(projectId)
  const { mutate } = mutation
  return useCallback(
    (tagId: string, value: number | boolean | string) => {
      if (!projectId) return
      mutate(
        { tagId, value, consumer },
        {
          onSuccess: () => toast.success(t('liveData.writeSuccess', { value: String(value) })),
          onError: (error) => toast.error(getErrorMessage(error, t('liveData.writeFailed'))),
        },
      )
    },
    [consumer, mutate, projectId, t],
  )
}
