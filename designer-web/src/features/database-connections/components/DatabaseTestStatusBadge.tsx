import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { DatabaseTestErrorCode, DatabaseTestStatus } from '../types'
import { databaseTestErrorKey } from '../utils/database-connection-errors'

interface DatabaseTestStatusBadgeProps {
  status: DatabaseTestStatus | null
  errorCode?: DatabaseTestErrorCode | null
  pending?: boolean
}

export function DatabaseTestStatusBadge({
  status,
  errorCode,
  pending = false,
}: DatabaseTestStatusBadgeProps) {
  const { t } = useTranslation()

  if (pending) {
    return (
      <Badge variant="info" className="gap-1 font-normal">
        <Loader2 className="size-3 animate-spin" />
        <span>{t('databaseConnections.status.testing')}</span>
      </Badge>
    )
  }

  if (status === 'SUCCESS') {
    return (
      <Badge variant="active" className="font-normal">
        {t('databaseConnections.status.success')}
      </Badge>
    )
  }

  if (status === 'FAILED') {
    const errorMsg = t(databaseTestErrorKey(errorCode))
    return (
      <div className="flex flex-col items-start gap-0.5">
        <Badge variant="destructive" className="font-normal">
          {t('databaseConnections.status.failed')}
        </Badge>
        {errorCode && (
          <span className="text-xs text-muted-foreground" title={errorMsg}>
            {errorMsg}
          </span>
        )}
      </div>
    )
  }

  return (
    <Badge variant="offline" className="font-normal">
      {t('databaseConnections.status.untested')}
    </Badge>
  )
}
