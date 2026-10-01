import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'

export function ProjectStatusBadge({ status }: { status?: string }) {
  const { t } = useTranslation()
  return (status || '').toUpperCase() === 'RUNNING' ? (
    <Badge variant="active">{t('projects.status.running')}</Badge>
  ) : (
    <Badge variant="offline">{t('projects.status.stopped')}</Badge>
  )
}
