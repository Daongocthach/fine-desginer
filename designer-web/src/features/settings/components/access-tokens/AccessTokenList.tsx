import { useState } from 'react'
import { KeyRound, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { confirmDialog, EmptyState } from '@/common/components/feedback'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { formatDateParts, formatRelativeTime } from '@/utils/date.utils'
import { useRevokeAccessToken } from '../../hooks/useAccessTokens'
import type { AccessToken } from '../../types/access-token.types'

interface AccessTokenListProps {
  tokens: readonly AccessToken[]
}

export function AccessTokenList({ tokens }: AccessTokenListProps) {
  const { t, i18n } = useTranslation()
  const revokeToken = useRevokeAccessToken()
  /** Time the list was opened; expiry badges do not need to tick. */
  const [now] = useState(() => Date.now())

  const revoke = async (token: AccessToken) => {
    const confirmed = await confirmDialog({
      title: t('settings.accessTokens.revokeTitle'),
      message: t('settings.accessTokens.revokeMessage', { name: token.name }),
      confirmLabel: t('settings.accessTokens.revoke'),
      destructive: true,
    })
    if (!confirmed) return
    try {
      await revokeToken.mutateAsync(token.id)
      toast.success(t('settings.accessTokens.revoked'))
    } catch (error) {
      toast.error(getErrorMessage(error, t('settings.accessTokens.revokeError')))
    }
  }

  if (!tokens.length)
    return (
      <EmptyState
        icon={KeyRound}
        title={t('settings.accessTokens.emptyTitle')}
        description={t('settings.accessTokens.emptyDescription')}
        className="min-h-[200px] p-10"
      />
    )

  const date = (value: string) => formatDateParts(value, i18n.language).date

  return (
    <Card className="overflow-hidden">
      <ul role="list" className="divide-y divide-border">
        {tokens.map((token) => {
          const expired = token.expiresAt !== null && new Date(token.expiresAt).getTime() <= now
          return (
            <li key={token.id} className="flex min-w-0 flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
              <KeyRound size={18} aria-hidden="true" className="shrink-0 text-foreground/70" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-medium text-foreground">{token.name}</span>
                  <Badge variant={token.scope === 'WRITE' ? 'warning' : 'info'}>
                    {t(`settings.accessTokens.scope.${token.scope}`)}
                  </Badge>
                  {expired && <Badge variant="destructive">{t('settings.accessTokens.expired')}</Badge>}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  <span className="font-mono">{token.prefix}…</span>
                  {' · '}
                  {t('settings.accessTokens.createdAt', { date: date(token.createdAt) })}
                  {' · '}
                  {token.lastUsedAt
                    ? t('settings.accessTokens.lastUsed', { time: formatRelativeTime(token.lastUsedAt, i18n.language) })
                    : t('settings.accessTokens.neverUsed')}
                  {' · '}
                  {token.expiresAt
                    ? t('settings.accessTokens.expiresAt', { date: date(token.expiresAt) })
                    : t('settings.accessTokens.noExpiry')}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                disabled={revokeToken.isPending}
                onClick={() => void revoke(token)}
              >
                <Trash2 size={14} aria-hidden="true" /> {t('settings.accessTokens.revoke')}
              </Button>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
