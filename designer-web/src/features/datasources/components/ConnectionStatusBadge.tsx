import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import type { ConnectionTestResult } from '../types'

/** Latest test result of a connection; unknown until a supported test answered. */
export function ConnectionStatusBadge({ status }: { status: ConnectionTestResult | null | undefined }) {
  const { t } = useTranslation()
  if (!status || !status.supported) return <Badge variant="offline" shape="pill">{t('connections.status.unknown')}</Badge>
  return status.connected ? (
    <Badge variant="active" shape="pill">{t('connections.status.connected')}</Badge>
  ) : (
    <Badge variant="destructive" shape="pill">{t('connections.status.disconnected')}</Badge>
  )
}
