import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from '@/common/components/ui/sonner'
import { paths } from '@/constants/routes'
import { getErrorMessage } from '@/services/api'
import { tagUsageKeys } from '../designer.keys'
import { getTagUsages, type TagUsage } from '../services/tag-usages.service'

interface Options {
  projectId: string
  /** Screen open in the designer. */
  screenId?: string
  /** Opens the tag cross-reference (replace tag) dialog for a tag. */
  onShowDetails: (tagId: string) => void
}

type PlacedUsage = TagUsage & { screenId: string; widgetId: string }

/**
 * "Where used" of a tag: opens the screen holding its widgets (the open screen
 * first) and selects those widgets on the canvas. No dialog opens.
 */
export function useShowTagUsagesOnCanvas({ projectId, screenId, onShowDetails }: Options) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  return useCallback(
    async (tagId: string) => {
      const id = tagId.toLowerCase()
      try {
        // Always fresh: the widgets may have changed since the last load.
        const report = await queryClient.fetchQuery({
          queryKey: tagUsageKeys.project(projectId),
          queryFn: ({ signal }) => getTagUsages(projectId, signal),
          staleTime: 0,
        })
        const placed = report.usages.filter(
          (usage): usage is PlacedUsage =>
            usage.tagId.toLowerCase() === id && usage.screenId != null && usage.widgetId != null,
        )
        if (!placed.length) {
          toast.info(t('designer.tagUsages.notUsed'))
          return
        }

        // Distinct widget ids per screen, in the order the server reports them.
        const widgetsByScreen = new Map<string, string[]>()
        for (const usage of placed) {
          const ids = widgetsByScreen.get(usage.screenId) ?? []
          if (!ids.includes(usage.widgetId)) ids.push(usage.widgetId)
          widgetsByScreen.set(usage.screenId, ids)
        }
        const targetScreenId =
          screenId && widgetsByScreen.has(screenId) ? screenId : widgetsByScreen.keys().next().value!
        const widgetIds = widgetsByScreen.get(targetScreenId) ?? []

        navigate(`${paths.designer(targetScreenId)}?select=${encodeURIComponent(widgetIds.join(','))}`)
        toast.info(
          t('designer.tagUsages.pointed', { count: widgetIds.length, screens: widgetsByScreen.size }),
          { action: { label: t('designer.tagUsages.details'), onClick: () => onShowDetails(tagId) } },
        )
      } catch (error) {
        toast.error(getErrorMessage(error, t('designer.tagUsages.loadError')))
      }
    },
    [navigate, onShowDetails, projectId, queryClient, screenId, t],
  )
}
