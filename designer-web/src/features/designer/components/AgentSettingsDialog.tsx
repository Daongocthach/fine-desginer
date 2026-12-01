import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw, RotateCcw } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { Label } from '@/common/components/ui/label'
import { Progress } from '@/common/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import type { AgentSettings, AgentSkill, AgentUsage } from '@/features/designer/types'
import { quotaTone } from '../utils/agent-usage.utils'
import { confirmDialog } from '@/common/components/feedback'

export function AgentSettingsDialog({
  settings,
  initialSkills,
  initialModel,
  initialOutlineFirst = true,
  canEdit,
  refreshing,
  onRefresh,
  usage,
  usageRefreshing = false,
  onRefreshUsage,
  onSave,
  onClose,
}: {
  settings: AgentSettings
  initialSkills: AgentSkill[]
  initialModel: string
  initialOutlineFirst?: boolean
  canEdit: boolean
  refreshing: boolean
  onRefresh: () => void
  usage?: AgentUsage
  usageRefreshing?: boolean
  onRefreshUsage?: () => void
  onSave: (skills: AgentSkill[], model: string, outlineFirst: boolean) => void
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const [skills, setSkills] = useState(() => structuredClone(initialSkills))
  const [model, setModel] = useState(initialModel)
  const [outlineFirst, setOutlineFirst] = useState(initialOutlineFirst)
  const [confirmReset, setConfirmReset] = useState(false)
  const enabledCount = skills.filter((skill) => skill.enabled).length
  const dirty =
    model !== initialModel ||
    outlineFirst !== initialOutlineFirst ||
    JSON.stringify(skills) !== JSON.stringify(initialSkills)

  async function close() {
    if (!dirty || (await confirmDialog({ message: t('designer.agent.settings.discardConfirm'), destructive: true }))) {
      onClose()
    }
  }

  function toggleSkill(id: string, enabled: boolean) {
    setSkills((items) => items.map((item) => (item.id === id ? { ...item, enabled } : item)))
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) void close()
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        className="flex max-h-[92vh] w-[calc(100%-2rem)] max-w-3xl flex-col gap-0 overflow-hidden border-border/70 p-0 shadow-2xl"
      >
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4 pr-14">
          <DialogTitle>{t('designer.agent.settings.title')}</DialogTitle>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          <section aria-labelledby="agent-model-heading" className="space-y-3">
            <h3 id="agent-model-heading" className="text-sm font-semibold">
              {t('designer.agent.settings.modelHeading')}
            </h3>
            <Table className="table-fixed">
                <TableBody>
                  <TableRow>
                    <TableHead
                      scope="row"
                      className="h-auto w-28 bg-muted/30 px-3 py-3 text-xs font-medium normal-case tracking-normal sm:w-40"
                    >
                      <Label htmlFor="agent-settings-model" className="text-xs text-inherit">
                        {t('designer.agent.settings.modelLabel')}
                      </Label>
                    </TableHead>
                    <TableCell className="p-3">
                      <Select
                        value={model || '__auto'}
                        onValueChange={(value) => setModel(value === '__auto' ? '' : value)}
                        disabled={!canEdit || !settings.connected}
                      >
                        <SelectTrigger id="agent-settings-model" aria-label={t('designer.agent.settings.modelLabel')}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__auto">
                            {settings.defaultModel
                              ? t('designer.agent.settings.autoWithModel', { model: settings.defaultModel })
                              : t('designer.agent.settings.autoRecommended')}
                          </SelectItem>
                          {model && !settings.models.some((item) => item.id === model) && (
                            <SelectItem value={model}>
                              {t('designer.agent.settings.modelUnavailable', { model })}
                            </SelectItem>
                          )}
                          {settings.models.map((item) => (
                            <SelectItem key={item.id} value={item.id}>
                              {item.vision ? t('designer.agent.settings.modelWithVision', { model: item.id }) : item.id}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableHead
                      scope="row"
                      className="h-auto bg-muted/30 px-3 py-3 text-xs font-medium normal-case tracking-normal"
                    >
                      {t('designer.agent.settings.outlineFirstHeading')}
                    </TableHead>
                    <TableCell className="p-3">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id="agent-settings-outline"
                          checked={outlineFirst}
                          disabled={!canEdit}
                          onCheckedChange={(checked) => setOutlineFirst(checked === true)}
                        />
                        <Label htmlFor="agent-settings-outline" className="text-xs font-normal">
                          {t('designer.agent.settings.outlineFirstLabel')}
                        </Label>
                      </div>
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableHead
                      scope="row"
                      className="h-auto bg-muted/30 px-3 py-3 text-xs font-medium normal-case tracking-normal"
                    >
                      {t('designer.agent.settings.connectionHeading')}
                    </TableHead>
                    <TableCell className="p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={settings.connected ? 'active' : 'destructive'}>
                          {settings.connected
                            ? t('designer.agent.settings.connected')
                            : t('designer.agent.settings.disconnected')}
                        </Badge>
                        {!settings.connected && (
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={onRefresh}
                            disabled={refreshing}
                            aria-label={t('designer.agent.settings.recheckConnection')}
                          >
                            <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
                          </Button>
                        )}
                      </div>
                      {!settings.connected && (
                        <p className="mt-2 break-words text-xs leading-5 text-destructive">{settings.message}</p>
                      )}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
          </section>

          {settings.connected && usage && (
            <section aria-labelledby="agent-usage-heading" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id="agent-usage-heading" className="text-sm font-semibold">
                  {t('designer.agent.usage.heading')}
                </h3>
                {onRefreshUsage && usage.configured && (
                  <SimpleTooltip content={t('designer.agent.usage.refresh')}>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={onRefreshUsage}
                      disabled={usageRefreshing}
                      aria-label={t('designer.agent.usage.refresh')}
                    >
                      <RefreshCw className={cn('h-3.5 w-3.5', usageRefreshing && 'animate-spin')} />
                    </Button>
                  </SimpleTooltip>
                )}
              </div>
              {!usage.configured ? (
                <p className="text-xs leading-5 text-muted-foreground">{t('designer.agent.usage.notConfigured')}</p>
              ) : usage.message ? (
                <p className="break-words text-xs leading-5 text-destructive">{usage.message}</p>
              ) : !usage.accounts.length ? (
                <p className="text-xs leading-5 text-muted-foreground">{t('designer.agent.usage.noAccounts')}</p>
              ) : (
                <Table className="table-fixed">
                    <TableHeader className="bg-muted/30">
                      <TableRow>
                        <TableHead className="px-3 text-xs font-medium normal-case tracking-normal">
                          {t('designer.agent.usage.window')}
                        </TableHead>
                        <TableHead className="w-40 px-3 text-xs font-medium normal-case tracking-normal">
                          {t('designer.agent.usage.remaining')}
                        </TableHead>
                        <TableHead className="w-32 px-3 text-xs font-medium normal-case tracking-normal">
                          {t('designer.agent.usage.resetAt')}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {usage.accounts.map((account, index) => [
                        <TableRow key={`${index}-name`} className="bg-muted/10">
                          <TableCell colSpan={3} className="px-3 py-2 text-xs font-medium">
                            {account.name}
                            {account.plan ? <span className="ml-2 text-muted-foreground">{account.plan}</span> : null}
                            {account.error ? (
                              <span className="ml-2 break-words font-normal text-destructive">{account.error}</span>
                            ) : null}
                          </TableCell>
                        </TableRow>,
                        ...account.quotas.map((quota) => (
                          <TableRow key={`${index}-${quota.key}`}>
                            <TableCell className="truncate px-3 py-2 text-xs">{quota.label}</TableCell>
                            <TableCell className="px-3 py-2">
                              <div className="flex items-center gap-2">
                                <Progress
                                  value={quota.remainingPercent}
                                  aria-label={quota.label}
                                  className="h-1.5 flex-1"
                                  indicatorClassName={cn(
                                    'rounded-full',
                                    quota.remainingPercent <= 10
                                      ? 'bg-destructive'
                                      : quota.remainingPercent <= 30
                                        ? 'bg-warning'
                                        : 'bg-success',
                                  )}
                                />
                                <span
                                  className={cn(
                                    'w-10 text-right text-xs tabular-nums',
                                    quotaTone(quota.remainingPercent),
                                  )}
                                >
                                  {quota.remainingPercent}%
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="px-3 py-2 text-xs text-muted-foreground">
                              {quota.resetAt
                                ? new Date(quota.resetAt).toLocaleString(i18n.language, {
                                    day: '2-digit',
                                    month: '2-digit',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : '—'}
                            </TableCell>
                          </TableRow>
                        )),
                      ])}
                    </TableBody>
                  </Table>
              )}
            </section>
          )}

          <section aria-labelledby="agent-skills-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="agent-skills-heading" className="text-sm font-semibold">
                {t('designer.agent.settings.skillsHeading')}
              </h3>
              <span className="text-xs text-muted-foreground">
                {t('designer.agent.settings.enabledCount', { enabled: enabledCount, total: skills.length })}
              </span>
            </div>
            <Table className="table-fixed">
              <TableHeader className="bg-muted/30">
                <TableRow>
                  <TableHead className="px-3 text-xs font-medium normal-case tracking-normal">
                    {t('table.name')}
                  </TableHead>
                  <TableHead className="w-20 px-3 text-center text-xs font-medium normal-case tracking-normal">
                    {t('table.status')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {skills.map((skill) => (
                  <TableRow key={skill.id}>
                    <TableCell className="break-words p-3 font-medium">
                      <Label htmlFor={`agent-skill-${skill.id}`} className="cursor-pointer text-xs text-inherit">
                        {skill.name}
                      </Label>
                    </TableCell>
                    <TableCell className="p-3 text-center">
                      <Checkbox
                        id={`agent-skill-${skill.id}`}
                        checked={skill.enabled}
                        disabled={!canEdit}
                        onCheckedChange={(checked) => toggleSkill(skill.id, checked === true)}
                        aria-label={t('designer.agent.settings.enableSkill', { name: skill.name })}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border bg-muted/20 px-5 py-3">
          <Button
            variant="ghost"
            disabled={!canEdit}
            onClick={() => {
              if (!confirmReset) {
                setConfirmReset(true)
                return
              }
              setSkills(structuredClone(settings.defaultSkills))
              setModel('')
              setOutlineFirst(true)
              setConfirmReset(false)
            }}
          >
            <RotateCcw className="h-4 w-4" />
            {confirmReset ? t('designer.agent.settings.confirmReset') : t('designer.agent.settings.restoreDefaults')}
          </Button>
          <div className="ml-auto flex gap-2">
            <Button variant="outline" onClick={() => void close()}>
              {t('common.cancel')}
            </Button>
            <Button
              disabled={!canEdit || !dirty}
              onClick={() => {
                onSave(skills, model === '__auto' ? '' : model, outlineFirst)
                onClose()
              }}
            >
              {t('designer.agent.settings.save')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
