import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Eraser, Terminal } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import type { ScriptConsoleEntry, ScriptHostController } from '../script-host/script-host'
import { useScriptConsole } from '../script-host/script-host.context'

const ALL = '__all'

const LEVEL_CLASS: Record<ScriptConsoleEntry['level'], string> = {
  log: 'text-foreground',
  info: 'text-muted-foreground',
  warn: 'text-warning',
  error: 'text-destructive',
  command: 'text-info',
}

/**
 * Console of script hosts (designer test runs and preview): `ctx.log`, errors,
 * recorded commands and run times, with the widget/event that caused them.
 * Keeps the last 200 lines of each host; can be cleared and filtered by file.
 */
export function ScriptConsolePanel({
  hosts,
  className,
}: {
  hosts: ReadonlyArray<ScriptHostController | null>
  className?: string
}) {
  const { t } = useTranslation()
  const first = useScriptConsole(hosts[0] ?? null)
  const second = useScriptConsole(hosts[1] ?? null)
  const [file, setFile] = useState(ALL)
  const entries = [...first, ...second].sort((a, b) => a.at - b.at || a.id - b.id)
  const files = [...new Set(entries.map((entry) => entry.assetName).filter((name): name is string => Boolean(name)))]
  const shown = file === ALL ? entries : entries.filter((entry) => entry.assetName === file)
  const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  return (
    <section
      aria-label={t('scripts.console.title')}
      className={cn('flex min-h-0 flex-col border-t border-border bg-card text-xs text-card-foreground', className)}
    >
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border px-2">
        <Terminal size={14} aria-hidden="true" className="text-muted-foreground" />
        <h2 className="font-semibold">{t('scripts.console.title')}</h2>
        <span className="text-muted-foreground">{t('scripts.console.count', { count: shown.length })}</span>
        <div className="ml-auto flex items-center gap-1">
          <Select value={file} onValueChange={setFile}>
            <SelectTrigger aria-label={t('scripts.console.filter')} className="h-7 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="text-xs">
              <SelectItem value={ALL}>{t('scripts.console.allFiles')}</SelectItem>
              {files.map((name) => (
                <SelectItem key={name} value={name}>
                  <span className="font-mono">{name}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <SimpleTooltip content={t('scripts.console.clear')}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('scripts.console.clear')}
              onClick={() => hosts.forEach((host) => host?.clearConsole())}
            >
              <Eraser size={13} />
            </Button>
          </SimpleTooltip>
        </div>
      </div>
      <ol className="min-h-0 flex-1 overflow-y-auto px-2 py-1 font-mono" aria-live="polite">
        {shown.length === 0 && <li className="py-1 font-sans text-muted-foreground">{t('scripts.console.empty')}</li>}
        {shown.map((entry) => (
          <li
            key={`${entry.at}:${entry.id}:${entry.level}`}
            className={cn('flex gap-2 py-0.5', LEVEL_CLASS[entry.level])}
          >
            <span className="shrink-0 text-muted-foreground">{time.format(entry.at)}</span>
            {entry.level === 'error' && (
              <span className="shrink-0 font-sans font-semibold">{t('scripts.console.error')}</span>
            )}
            <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">{entry.text}</span>
            {entry.durationMs !== undefined && (
              <span className="shrink-0 text-muted-foreground">
                {t('scripts.console.duration', { ms: entry.durationMs })}
              </span>
            )}
            {(entry.source || entry.assetName) && (
              <SimpleTooltip content={entry.source}>
                <span className="shrink-0 truncate text-muted-foreground">
                  {[entry.source, entry.assetName && `${entry.assetName}${entry.fn ? `#${entry.fn}` : ''}`]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </SimpleTooltip>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}
