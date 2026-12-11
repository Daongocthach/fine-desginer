import { CheckCircle2, Download, RefreshCw, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { useSystemUpdate } from '@/features/system'
import { SettingsCard, SettingsItem } from './SettingsCard'

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return ''
  const mb = bytes / (1024 * 1024)
  return `${mb.toFixed(1)} MB`
}

/** Shows installed version, checks internal versions.json manifest, and offers direct installer downloads. */
export function SystemUpdateCard() {
  const { t } = useTranslation()
  const { data, isLoading, isFetching, refetch } = useSystemUpdate()

  const downloadEntries = Object.entries(data?.downloads ?? {})
  const recommended = data?.recommendedDownload

  return (
    <SettingsCard
      title={t('settings.updates.title')}
      action={
        <Button type="button" variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
          <RefreshCw size={14} className={isFetching ? 'animate-spin' : undefined} />
          {t('settings.updates.checkNow')}
        </Button>
      }
    >
      <SettingsItem
        title={t('settings.updates.currentVersion')}
        description={
          data?.manifestUrl
            ? t('settings.updates.sourceDescription', { url: data.manifestUrl })
            : t('settings.updates.notConfigured')
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-mono">
            v{data?.currentVersion ?? '—'}
          </Badge>
          {data?.platform ? (
            <Badge variant="secondary" className="font-mono text-xs">
              {data.platform}
            </Badge>
          ) : null}
        </div>
      </SettingsItem>

      <SettingsItem
        title={t('settings.updates.statusTitle')}
        description={
          isLoading
            ? t('settings.updates.checking')
            : !data?.configured
              ? t('settings.updates.notConfigured')
              : !data.reachable
                ? t('settings.updates.unreachable', { error: data.error ?? '' })
                : data.hasUpdate
                  ? data.notes || t('settings.updates.availableDescription', { version: data.latestVersion })
                  : t('settings.updates.upToDateDescription', { version: data.latestVersion ?? data.currentVersion })
        }
      >
        {isLoading ? (
          <Badge variant="secondary">{t('settings.updates.checking')}</Badge>
        ) : !data?.configured ? (
          <Badge variant="outline">{t('settings.updates.disabled')}</Badge>
        ) : !data.reachable ? (
          <Badge variant="outline" className="gap-1 text-warning">
            <TriangleAlert size={12} aria-hidden="true" />
            {t('settings.updates.offline')}
          </Badge>
        ) : data.hasUpdate ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="font-mono">v{data.latestVersion}</Badge>
            {recommended ? (
              <Button asChild size="sm">
                <a href={recommended.url} download={recommended.filename}>
                  <Download size={14} aria-hidden="true" />
                  {t('settings.updates.downloadRecommended')}
                  {recommended.size ? ` (${formatFileSize(recommended.size)})` : ''}
                </a>
              </Button>
            ) : null}
          </div>
        ) : (
          <Badge variant="secondary" className="gap-1 text-success">
            <CheckCircle2 size={12} aria-hidden="true" />
            {t('settings.updates.upToDate')}
          </Badge>
        )}
      </SettingsItem>

      {downloadEntries.length > 0 ? (
        <SettingsItem
          title={t('settings.updates.installersTitle')}
          description={t('settings.updates.installersDescription')}
        >
          <div className="flex flex-wrap items-center gap-2">
            {downloadEntries.map(([platformKey, artifact]) => (
              <Button key={platformKey} asChild variant="outline" size="sm">
                <a href={artifact.url} download={artifact.filename}>
                  <Download size={14} aria-hidden="true" />
                  {platformKey}
                  {artifact.size ? ` · ${formatFileSize(artifact.size)}` : ''}
                </a>
              </Button>
            ))}
          </div>
        </SettingsItem>
      ) : null}
    </SettingsCard>
  )
}
