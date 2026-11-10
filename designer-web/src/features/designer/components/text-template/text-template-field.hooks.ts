import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useProjectTags } from '@/features/tags/hooks'
import type { TextTemplateIssue } from '@/features/widgets/types'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'

export function useTemplateTags(projectId?: string) {
  const { t } = useTranslation()
  const query = useProjectTags(projectId)
  const tags = useMemo(
    () => (query.data ?? []).filter((tag) => tagBelongsToProject(tag, projectId)),
    [projectId, query.data],
  )
  const error = query.error ? t('designer.textTemplate.loadTagsError') : null
  return { tags, loading: query.isLoading, error, retry: () => void query.refetch() }
}

export function issueMessage(t: (key: string, options?: Record<string, unknown>) => string, issue: TextTemplateIssue) {
  return t(`designer.textTemplate.issues.${issue.code}`, { ...issue.params, close: '}}' })
}
