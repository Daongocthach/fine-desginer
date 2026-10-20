import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/common/components/ui/card'
import { claudeMcpCommand, vscodeMcpConfig } from '../../utils/mcp-setup.utils'
import { CopyableCode } from './CopyableCode'

interface McpSetupCardProps {
  serverUrl: string
}

/** How to connect Claude Code or VSCode to the MCP endpoint. */
export function McpSetupCard({ serverUrl }: McpSetupCardProps) {
  const { t } = useTranslation()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t('settings.accessTokens.setupTitle')}</CardTitle>
        <CardDescription>{t('settings.accessTokens.setupDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <CopyableCode label={t('settings.accessTokens.serverUrl')} value={serverUrl} />
        <CopyableCode label={t('settings.accessTokens.claudeCode')} value={claudeMcpCommand(serverUrl)} />
        <CopyableCode label={t('settings.accessTokens.vscode')} value={vscodeMcpConfig(serverUrl)} />
        <p className="text-xs leading-5 text-muted-foreground">{t('settings.accessTokens.setupHint')}</p>
      </CardContent>
    </Card>
  )
}
