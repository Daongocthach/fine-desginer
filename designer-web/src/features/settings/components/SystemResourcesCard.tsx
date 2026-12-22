import { Link } from 'react-router-dom'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { ROUTES } from '@/constants/routes'
import { SystemResourcesTable } from '@/features/system/components/health/SystemResourcesTable'
import { useBackendHealth } from '@/features/system/hooks'
import { cn } from '@/utils/cn'
import { SettingsCard, SettingsItem } from './SettingsCard'

const REFRESH_MS = 5000

/** Live server resources (RAM, process memory, disk, OS) refreshed every 5 seconds. */
export function SystemResourcesCard() {
  const { t } = useTranslation()
  const backend = useBackendHealth({ refetchInterval: REFRESH_MS })
  const system = backend.data?.system

  return (
    <SettingsCard
      title={t('settings.resources.title')}
      description={t('settings.resources.refreshHint', { seconds: REFRESH_MS / 1000 })}
      action={
        <SimpleTooltip content={t('settings.resources.refresh')}>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('settings.resources.refresh')}
            className="text-muted-foreground hover:text-foreground"
            onClick={() => void backend.refetch()}
          >
            <RefreshCw size={16} className={cn(backend.isFetching && 'animate-spin')} />
          </Button>
        </SimpleTooltip>
      }
    >
      {system ? (
        <SystemResourcesTable system={system} compact />
      ) : (
        <p className="px-5 py-6 text-pj-body text-muted-foreground">
          {backend.isError ? t('settings.resources.unavailable') : t('systemHealth.loading')}
        </p>
      )}
      <div className="border-t border-border">
        <SettingsItem title={t('settings.errorLogs.title')} description={t('settings.errorLogs.description')}>
          <Button asChild variant="outline" size="sm" className="h-9">
            <Link to={ROUTES.errorLogs}>
              <AlertTriangle size={14} className="text-muted-foreground" />
              {t('settings.errorLogs.open')}
            </Link>
          </Button>
        </SettingsItem>
      </div>
    </SettingsCard>
  )
}
