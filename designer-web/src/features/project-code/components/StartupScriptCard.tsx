import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Play, Power } from 'lucide-react'
import { Badge, type BadgeProps } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { useProjectStartup, useRunProjectStartup, useUpdateProjectStartup } from '../hooks'
import type { CodeAsset, StartupRun } from '../types'
import { scriptFunctionNames } from '../utils/script-exports'
import { defaultStartupFunction } from '../utils/startup.utils'

const OFF = '__off__'

const STATUS_VARIANT: Record<StartupRun['status'], BadgeProps['variant']> = {
  RUNNING: 'info',
  DONE: 'active',
  FAILED: 'destructive',
  STOPPED: 'offline',
}

/**
 * The script function the server runs once when the project starts, and its
 * last run (status, error, log). One per project.
 */
export function StartupScriptCard({
  projectId,
  scripts,
  canEdit,
  projectRunning,
}: {
  projectId: string
  scripts: readonly CodeAsset[]
  canEdit: boolean
  projectRunning: boolean
}) {
  const { t } = useTranslation()
  const query = useProjectStartup(projectId, projectRunning)
  const update = useUpdateProjectStartup(projectId)
  const rerun = useRunProjectStartup(projectId)
  const startup = query.data
  const script = scripts.find((item) => item.id === startup?.scriptId)
  const functions = useMemo(() => (script ? scriptFunctionNames(script.source) : []), [script])
  const run = startup?.run ?? null
  const disabled = !canEdit || update.isPending || query.isPending

  const save = (scriptId: string | null, fn: string | null) =>
    update.mutate(
      { scriptId, function: fn },
      { onError: (error) => toast.error(getErrorMessage(error, t('scripts.startup.saveFailed'))) },
    )
  const chooseScript = (id: string) => {
    if (id === OFF) return save(null, null)
    const next = scripts.find((item) => item.id === id)
    const fn = next && defaultStartupFunction(scriptFunctionNames(next.source))
    if (fn) save(id, fn)
    else toast.error(t('scripts.startup.noFunctions'))
  }

  return (
    <Card className="space-y-2.5 border-border/70 p-3" aria-labelledby="startup-script-title">
      <div className="flex items-center gap-2">
        <Power size={14} className="shrink-0 text-primary" aria-hidden="true" />
        <h3 id="startup-script-title" className="min-w-0 flex-1 truncate text-xs font-semibold">
          {t('scripts.startup.title')}
        </h3>
        {run && (
          <Badge variant={STATUS_VARIANT[run.status]} size="sm" shape="pill">
            {t(`scripts.startup.status.${run.status}`)}
          </Badge>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Select value={startup?.scriptId ?? OFF} onValueChange={chooseScript} disabled={disabled}>
          <SelectTrigger label={t('scripts.startup.script')} className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={OFF}>{t('scripts.startup.off')}</SelectItem>
            {scripts.map((item) => (
              <SelectItem key={item.id} value={item.id} className="font-mono">
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={startup?.function ?? ''}
          onValueChange={(fn) => startup?.scriptId && save(startup.scriptId, fn)}
          disabled={disabled || !script}
        >
          <SelectTrigger label={t('scripts.startup.function')} className="h-8 font-mono text-xs">
            <SelectValue placeholder="—" />
          </SelectTrigger>
          <SelectContent>
            {functions.map((fn) => (
              <SelectItem key={fn} value={fn} className="font-mono">
                {fn}()
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {run && <StartupRunDetails run={run} />}
      {startup?.scriptId && (
        <SimpleTooltip content={projectRunning ? undefined : t('scripts.startup.runNeedsRunning')}>
          <span className="inline-flex">
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={!canEdit || !projectRunning || rerun.isPending || run?.status === 'RUNNING'}
              onClick={() =>
                rerun.mutate(undefined, {
                  onError: (error) => toast.error(getErrorMessage(error, t('scripts.startup.runFailed'))),
                })
              }
            >
              <Play size={12} aria-hidden="true" />
              {t('scripts.startup.runAgain')}
            </Button>
          </span>
        </SimpleTooltip>
      )}
    </Card>
  )
}

function StartupRunDetails({ run }: { run: StartupRun }) {
  const { t } = useTranslation()
  return (
    <div className="space-y-1.5 text-2xs" aria-live="polite">
      <p className="text-muted-foreground">
        {t('scripts.startup.lastRun', {
          name: `${run.scriptName} → ${run.function}()`,
          time: new Date(run.startedAt).toLocaleString(),
        })}
      </p>
      {run.error && (
        <p role="alert" className="break-words font-mono text-destructive">
          {run.error}
        </p>
      )}
      {run.logs.length > 0 && (
        <details>
          <summary className="cursor-pointer text-muted-foreground">
            {t('scripts.startup.logs', { count: run.logs.length })}
          </summary>
          <ol className="mt-1 max-h-40 space-y-0.5 overflow-y-auto rounded-md bg-muted p-1.5 font-mono">
            {run.logs.map((entry, index) => (
              <li
                key={index}
                className={cn(
                  'break-words',
                  entry.level === 'error' && 'text-destructive',
                  entry.level === 'warn' && 'text-warning',
                )}
              >
                {entry.message}
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  )
}
