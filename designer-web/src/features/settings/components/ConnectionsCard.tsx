import { Link } from 'react-router-dom'
import { Copy, KeyRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { ROUTES } from '@/constants/routes'
import { copyText } from '../utils/clipboard'
import { SettingsCard, SettingsItem } from './SettingsCard'

/** Address devices on the shop floor open, and the personal MCP access tokens. */
export function ConnectionsCard() {
  const { t } = useTranslation()
  const address = window.location.origin

  const copy = async () => {
    if (await copyText(address)) toast.success(t('settings.connectionUrls.copied'))
    else toast.error(t('settings.accessTokens.copyFailed'))
  }

  return (
    <SettingsCard title={t('settings.connections')}>
      <SettingsItem title={t('settings.connectionUrls.title')} description={t('settings.connectionUrls.description')}>
        <div className="flex h-9 items-center gap-1 rounded-lg border border-border bg-muted/50 pl-3 pr-1">
          <span className="select-all font-mono text-xs text-foreground/80">{address}</span>
          <SimpleTooltip content={t('settings.connectionUrls.copy')}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('settings.connectionUrls.copy')}
              className="text-muted-foreground hover:text-foreground"
              onClick={() => void copy()}
            >
              <Copy size={14} />
            </Button>
          </SimpleTooltip>
        </div>
      </SettingsItem>
      <SettingsItem title={t('settings.accessTokens.title')} description={t('settings.accessTokens.description')}>
        <Button asChild variant="outline" size="sm" className="h-9">
          <Link to={ROUTES.accessTokens}>
            <KeyRound size={14} className="text-muted-foreground" />
            {t('settings.accessTokens.manage')}
          </Link>
        </Button>
      </SettingsItem>
    </SettingsCard>
  )
}
