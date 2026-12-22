import { useState } from 'react'
import { KeyRound, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { confirmDialog, EmptyState } from '@/common/components/feedback'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { listTable } from '@/common/components/ui/list-table'
import { toast } from '@/common/components/ui/sonner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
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
      <div className="flex min-h-[240px] items-center justify-center rounded-xl border border-pj-border bg-pj-surface p-6 shadow-pj-xs">
        <EmptyState
          icon={KeyRound}
          title={t('settings.accessTokens.emptyTitle')}
          description={t('settings.accessTokens.emptyDescription')}
          className="border-0"
        />
      </div>
    )

  const date = (value: string) => formatDateParts(value, i18n.language).date

  return (
    <div className={listTable.container}>
      <div className={listTable.scroll}>
        <Table wrapperClassName={listTable.wrapper} className={listTable.table}>
          <TableHeader className={listTable.header}>
            <TableRow className={listTable.headRow}>
              <TableHead className={listTable.head}>{t('settings.accessTokens.nameLabel')}</TableHead>
              <TableHead className={listTable.head}>{t('settings.accessTokens.token')}</TableHead>
              <TableHead className={listTable.head}>{t('settings.accessTokens.scopeLabel')}</TableHead>
              <TableHead className={listTable.head}>{t('settings.accessTokens.expiryLabel')}</TableHead>
              <TableHead className={cn(listTable.head, 'text-right')}>{t('common.actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className={listTable.body}>
            {tokens.map((token) => {
              const expired = token.expiresAt !== null && new Date(token.expiresAt).getTime() <= now
              return (
                <TableRow key={token.id} className={listTable.row}>
                  <TableCell className={listTable.cell}>
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          'flex size-8 shrink-0 items-center justify-center rounded-lg border',
                          expired
                            ? 'border-destructive/25 bg-destructive/10 text-destructive'
                            : 'border-pj-border bg-muted/50 text-pj-fg-2',
                        )}
                      >
                        <KeyRound size={15} aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className={listTable.title}>{token.name}</p>
                        <p className={listTable.subtitle}>
                          {t('settings.accessTokens.createdAt', { date: date(token.createdAt) })}
                          {' · '}
                          {token.lastUsedAt
                            ? t('settings.accessTokens.lastUsed', {
                                time: formatRelativeTime(token.lastUsedAt, i18n.language),
                              })
                            : t('settings.accessTokens.neverUsed')}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className={listTable.cell}>
                    <code className="rounded-md border border-pj-border bg-muted/50 px-2 py-0.5 font-mono text-xs text-pj-fg">
                      {token.prefix}…
                    </code>
                  </TableCell>
                  <TableCell className={listTable.cell}>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={token.scope === 'WRITE' ? 'warning' : 'info'}>
                        {t(`settings.accessTokens.scope.${token.scope}`)}
                      </Badge>
                      {expired && <Badge variant="destructive">{t('settings.accessTokens.expired')}</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className={cn(listTable.cell, 'text-pj-muted')}>
                    {token.expiresAt
                      ? t('settings.accessTokens.expiresAt', { date: date(token.expiresAt) })
                      : t('settings.accessTokens.noExpiry')}
                  </TableCell>
                  <TableCell className={cn(listTable.cell, 'text-right')}>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      disabled={revokeToken.isPending}
                      onClick={() => void revoke(token)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      {t('settings.accessTokens.revoke')}
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
