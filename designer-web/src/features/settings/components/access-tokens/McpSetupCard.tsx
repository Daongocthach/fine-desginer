import { useState } from 'react'
import { Code2, Info, Terminal } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/common/components/ui/card'
import { cn } from '@/utils/cn'
import { claudeMcpCommand, vscodeMcpConfig } from '../../utils/mcp-setup.utils'
import { CopyableCode } from './CopyableCode'

interface McpSetupCardProps {
  serverUrl: string
}

type ClientTab = 'claude' | 'vscode'

/** Interactive setup guide for connecting Claude Code or VSCode to the MCP endpoint. */
export function McpSetupCard({ serverUrl }: McpSetupCardProps) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<ClientTab>('claude')

  return (
    <Card className="overflow-hidden border-border shadow-xs">
      <CardHeader className="border-b border-border/70 bg-muted/20 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
            <Terminal size={17} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <CardTitle className="text-base">{t('settings.accessTokens.setupTitle')}</CardTitle>
            <CardDescription className="mt-0.5 text-xs">{t('settings.accessTokens.setupDescription')}</CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-5">
        <CopyableCode label={t('settings.accessTokens.serverUrl')} value={serverUrl} />

        <div className="space-y-3">
          <div className="inline-flex w-full rounded-lg border border-border bg-muted/40 p-1">
            <button
              type="button"
              onClick={() => setTab('claude')}
              className={cn(
                'flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all',
                tab === 'claude'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Terminal size={13} aria-hidden="true" />
              {t('settings.accessTokens.claudeCode')}
            </button>
            <button
              type="button"
              onClick={() => setTab('vscode')}
              className={cn(
                'flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all',
                tab === 'vscode'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Code2 size={13} aria-hidden="true" />
              {t('settings.accessTokens.vscode')}
            </button>
          </div>

          {tab === 'claude' ? (
            <CopyableCode label={t('settings.accessTokens.claudeCode')} value={claudeMcpCommand(serverUrl)} />
          ) : (
            <CopyableCode label={t('settings.accessTokens.vscode')} value={vscodeMcpConfig(serverUrl)} />
          )}
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-2.5 text-xs leading-5 text-muted-foreground">
          <Info size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
          <p>{t('settings.accessTokens.setupHint')}</p>
        </div>
      </CardContent>
    </Card>
  )
}
