import { FileInput, Monitor, Power } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import type { CodeUsage } from '@/features/project-code/types'

interface ScreenGroup {
  key: string
  name: string
  usages: CodeUsage[]
}

/** Groups usages by screen so each screen name is shown once; startup usages come first. */
function groupByScreen(usages: CodeUsage[]) {
  const startup = usages.filter((usage) => usage.kind === 'startup')
  const groups = new Map<string, ScreenGroup>()
  for (const usage of usages) {
    if (usage.kind === 'startup') continue
    const key = usage.screenId ?? usage.screenName ?? ''
    const group = groups.get(key) ?? { key, name: usage.screenName ?? '', usages: [] }
    group.usages.push(usage)
    groups.set(key, group)
  }
  return { startup, screens: [...groups.values()] }
}

/** Where a script is used, in a soft panel under its file: screens, then their widgets on one line each. */
export function ScriptUsageList({
  usages,
  importedBy,
  onOpenUsage,
}: {
  usages: CodeUsage[]
  importedBy: string[]
  onOpenUsage: (usage: CodeUsage) => void
}) {
  const { t } = useTranslation()
  const { startup, screens } = groupByScreen(usages)
  return (
    <div className="mt-0.5 mb-2 ml-5 space-y-2 rounded-lg bg-muted/60 p-1.5">
      {startup.map((usage, index) => (
        <UsageLine
          key={`startup:${index}`}
          icon={<Power size={13} className="shrink-0 text-success" aria-hidden="true" />}
          label={t('scripts.usage.startup')}
          usage={usage}
          onOpen={onOpenUsage}
        />
      ))}
      {screens.map((group) => (
        <section key={group.key} aria-label={group.name}>
          <div className="flex items-center gap-1.5 px-1.5 pb-0.5 text-2xs font-medium text-muted-foreground">
            <Monitor size={12} className="shrink-0" aria-hidden="true" />
            <span className="truncate">{group.name}</span>
          </div>
          <ul>
            {group.usages.map((usage, index) => (
              <li key={`${usage.widgetId ?? usage.handlerId ?? ''}:${usage.event ?? ''}:${index}`}>
                <UsageLine
                  label={usage.widgetName ?? t('scripts.usage.screenEvent')}
                  usage={usage}
                  onOpen={onOpenUsage}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {importedBy.map((name) => (
        <div key={name} className="flex min-w-0 items-center gap-1.5 px-1.5 text-xs text-muted-foreground">
          <FileInput size={13} className="shrink-0" aria-hidden="true" />
          <span className="truncate">{t('scripts.codeTab.importedBy', { name })}</span>
        </div>
      ))}
    </div>
  )
}

/** One usage on one line: widget name, event, and the function at the end. */
function UsageLine({
  icon,
  label,
  usage,
  onOpen,
}: {
  icon?: React.ReactNode
  label: string
  usage: CodeUsage
  onOpen: (usage: CodeUsage) => void
}) {
  const { t } = useTranslation()
  return (
    <Button
      variant="ghost"
      size="xs"
      className="h-7 w-full min-w-0 justify-start gap-1.5 rounded-md px-1.5 font-normal hover:bg-background"
      disabled={!usage.screenId}
      onClick={() => onOpen(usage)}
    >
      {icon ?? <span className="w-[13px] shrink-0" aria-hidden="true" />}
      <span className="min-w-0 truncate text-xs text-foreground">{label}</span>
      {usage.event && (
        <span className="shrink-0 text-2xs text-muted-foreground">
          {t(`scripts.events.${usage.event}`, usage.event)}
        </span>
      )}
      {usage.function && (
        <span className="ml-auto shrink-0 pl-2 font-mono text-2xs text-muted-foreground">{usage.function}()</span>
      )}
    </Button>
  )
}
