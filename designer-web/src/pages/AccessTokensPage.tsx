import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ErrorBanner, LoadingState } from '@/common/components/feedback'
import { Button } from '@/common/components/ui/button'
import { ROUTES } from '@/constants/routes'
import { AccessTokenCreateDialog } from '@/features/settings/components/access-tokens/AccessTokenCreateDialog'
import { AccessTokenList } from '@/features/settings/components/access-tokens/AccessTokenList'
import { useAccessTokens } from '@/features/settings/hooks/useAccessTokens'
import { mcpServerUrl } from '@/features/settings/utils/mcp-setup.utils'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { API_URL, getErrorMessage } from '@/services/api'

/** Personal access tokens management page using the standard full-width list table style. */
export default function AccessTokensPage() {
  const { t } = useTranslation()
  const [creating, setCreating] = useState(false)
  const tokens = useAccessTokens()
  const serverUrl = mcpServerUrl(API_URL, window.location.origin)

  return (
    <DashboardLayout contentClassName="projects-ui bg-pj-bg text-pj-fg md:px-8 md:py-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm" className="h-9">
            <Link to={ROUTES.settings}>
              <ArrowLeft size={14} aria-hidden="true" />
              {t('settings.backToSettings')}
            </Link>
          </Button>
          <h1 className="text-xl font-semibold tracking-tight text-pj-fg">{t('settings.accessTokens.title')}</h1>
        </div>
        <Button type="button" size="sm" className="h-9 gap-1.5" onClick={() => setCreating(true)}>
          <Plus size={15} aria-hidden="true" />
          {t('settings.accessTokens.createBtn')}
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4">
        {tokens.isPending ? (
          <div className="flex min-h-[240px] items-center justify-center rounded-xl border border-pj-border bg-pj-surface p-6 shadow-pj-xs">
            <LoadingState message={t('settings.accessTokens.loading')} className="rounded-none border-0" />
          </div>
        ) : tokens.isError ? (
          <ErrorBanner message={getErrorMessage(tokens.error, t('settings.accessTokens.loadError'))} />
        ) : (
          <AccessTokenList tokens={tokens.data} />
        )}
      </div>

      <AccessTokenCreateDialog open={creating} serverUrl={serverUrl} onClose={() => setCreating(false)} />
    </DashboardLayout>
  )
}
