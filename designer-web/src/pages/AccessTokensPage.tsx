import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ErrorBanner, LoadingState } from '@/common/components/feedback'
import { Button } from '@/common/components/ui/button'
import { AccessTokenCreateDialog } from '@/features/settings/components/access-tokens/AccessTokenCreateDialog'
import { AccessTokenList } from '@/features/settings/components/access-tokens/AccessTokenList'
import { McpSetupCard } from '@/features/settings/components/access-tokens/McpSetupCard'
import { SettingsSubpageLayout } from '@/features/settings/components/SettingsSubpageLayout'
import { useAccessTokens } from '@/features/settings/hooks/useAccessTokens'
import { mcpServerUrl } from '@/features/settings/utils/mcp-setup.utils'
import { API_URL, getErrorMessage } from '@/services/api'

/** Personal access tokens that let Claude Code, VSCode... use the design tools over MCP. */
export default function AccessTokensPage() {
  const { t } = useTranslation()
  const [creating, setCreating] = useState(false)
  const tokens = useAccessTokens()
  const serverUrl = mcpServerUrl(API_URL, window.location.origin)

  return (
    <SettingsSubpageLayout
      title={t('settings.accessTokens.title')}
      subtitle={t('settings.accessTokens.subtitle')}
      actions={
        <Button type="button" size="sm" onClick={() => setCreating(true)}>
          <Plus size={14} aria-hidden="true" /> {t('settings.accessTokens.createBtn')}
        </Button>
      }
    >
      <div className="grid w-full max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <section className="min-w-0 space-y-3">
          <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {t('settings.accessTokens.listTitle')}
          </h2>
          {tokens.isPending ? (
            <LoadingState message={t('settings.accessTokens.loading')} className="min-h-[200px]" />
          ) : tokens.isError ? (
            <ErrorBanner message={getErrorMessage(tokens.error, t('settings.accessTokens.loadError'))} />
          ) : (
            <AccessTokenList tokens={tokens.data} />
          )}
        </section>
        <McpSetupCard serverUrl={serverUrl} />
      </div>
      <AccessTokenCreateDialog open={creating} serverUrl={serverUrl} onClose={() => setCreating(false)} />
    </SettingsSubpageLayout>
  )
}
