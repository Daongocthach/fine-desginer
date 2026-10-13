import { useState, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Activity,
  Bot,
  Boxes,
  Check,
  Eye,
  Gauge,
  Image,
  LayoutDashboard,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  WandSparkles,
} from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { cn } from '@/utils/cn'
import type { AgentSettings, AgentSkill } from '@/features/designer/types'
import { confirmDialog } from '@/common/components/feedback'

const SKILL_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  'hmi-layout': LayoutDashboard,
  'widget-config': Boxes,
  'visual-style': Palette,
  'alarm-safety': ShieldAlert,
  'tag-binding': Activity,
  'reference-image': Image,
}

function modelLabel(id: string) {
  return id.split('/').at(-1)?.replaceAll('-', ' ') || id
}

export function AgentSettingsDialog({
  settings,
  initialSkills,
  initialModel,
  canEdit,
  refreshing,
  onRefresh,
  onSave,
  onClose,
}: {
  settings: AgentSettings
  initialSkills: AgentSkill[]
  initialModel: string
  canEdit: boolean
  refreshing: boolean
  onRefresh: () => void
  onSave: (skills: AgentSkill[], model: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [skills, setSkills] = useState(() => structuredClone(initialSkills))
  const [model, setModel] = useState(initialModel)
  const [confirmReset, setConfirmReset] = useState(false)
  const enabledCount = skills.filter((skill) => skill.enabled).length
  const dirty = model !== initialModel || JSON.stringify(skills) !== JSON.stringify(initialSkills)
  const selectedModel = settings.models.find((item) => item.id === model)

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
      <DialogContent className="flex max-h-[92vh] w-[calc(100%-2rem)] max-w-5xl flex-col gap-0 overflow-hidden border-border/70 p-0 shadow-2xl">
        <div className="relative overflow-hidden border-b border-border bg-[radial-gradient(circle_at_top_right,hsl(var(--primary)/0.16),transparent_42%)] px-6 py-5">
          <div className="absolute right-6 top-5 flex items-center gap-2">
            <Badge variant={settings.connected ? 'active' : 'destructive'} size="sm">
              <span className={cn('h-1.5 w-1.5 rounded-full', settings.connected ? 'bg-emerald-500' : 'bg-rose-500')} />
              {settings.connected ? t('designer.agent.settings.connected') : t('designer.agent.settings.disconnected')}
            </Badge>
          </div>
          <DialogHeader className="pr-32 text-left">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-lg shadow-primary/20">
              <WandSparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <DialogTitle className="text-xl">{t('designer.agent.settings.title')}</DialogTitle>
            <DialogDescription className="max-w-xl leading-5">
              {t('designer.agent.settings.description')}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="grid gap-6 p-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.4fr)]">
            <section className="space-y-4" aria-labelledby="agent-model-heading">
              <div>
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-md border border-primary/20 bg-primary/10 text-primary">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 id="agent-model-heading" className="text-sm font-semibold">
                      {t('designer.agent.settings.modelHeading')}
                    </h3>
                    <p className="text-xs text-muted-foreground">{t('designer.agent.settings.modelDescription')}</p>
                  </div>
                </div>
              </div>

              <Select value={model || '__auto'} onValueChange={setModel} disabled={!canEdit || !settings.connected}>
                <SelectTrigger
                  id="agent-settings-model"
                  label={t('designer.agent.settings.modelLabel')}
                  className="h-10"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__auto">{t('designer.agent.settings.autoRecommended')}</SelectItem>
                  {model && !settings.models.some((item) => item.id === model) && (
                    <SelectItem value={model}>{t('designer.agent.settings.modelUnavailable', { model })}</SelectItem>
                  )}
                  {settings.models.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.vision ? t('designer.agent.settings.modelWithVision', { model: item.id }) : item.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="rounded-xl border border-border bg-muted/30 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-primary shadow-xs">
                    {selectedModel?.vision ? <Eye className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold capitalize">
                        {model ? modelLabel(model) : t('designer.agent.settings.smartAuto')}
                      </p>
                      {(selectedModel?.vision || !model) && (
                        <Badge variant="info" size="sm">
                          {t('designer.agent.settings.vision')}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      {model
                        ? selectedModel?.vision
                          ? t('designer.agent.settings.visionModelDescription')
                          : t('designer.agent.settings.textModelDescription')
                        : settings.defaultModel
                          ? t('designer.agent.settings.autoModelDescriptionWithDefault', {
                              model: modelLabel(settings.defaultModel),
                            })
                          : t('designer.agent.settings.autoModelDescription')}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-md border border-border p-3">
                <div className="flex items-center gap-3">
                  <Gauge className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium">{t('designer.agent.settings.connectionHeading')}</p>
                    <p className="truncate text-[11px] text-muted-foreground" title={settings.message}>
                      {settings.message}
                    </p>
                  </div>
                  {!settings.connected && (
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={onRefresh}
                      disabled={refreshing}
                      aria-label={t('designer.agent.settings.recheckConnection')}
                    >
                      <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
                    </Button>
                  )}
                </div>
              </div>
            </section>

            <section className="space-y-4" aria-labelledby="agent-skills-heading">
              <div className="flex items-end justify-between gap-4">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-md border border-primary/20 bg-primary/10 text-primary">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 id="agent-skills-heading" className="text-sm font-semibold">
                      {t('designer.agent.settings.skillsHeading')}
                    </h3>
                    <p className="text-xs text-muted-foreground">{t('designer.agent.settings.skillsDescription')}</p>
                  </div>
                </div>
                <Badge variant="secondary" size="sm">
                  {t('designer.agent.settings.enabledCount', { enabled: enabledCount, total: skills.length })}
                </Badge>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {skills.map((skill) => {
                  const Icon = SKILL_ICONS[skill.id] ?? Sparkles
                  return (
                    <label
                      key={skill.id}
                      className={cn(
                        'group flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-all duration-200',
                        skill.enabled
                          ? 'border-primary/40 bg-primary/[0.06] shadow-xs'
                          : 'border-border bg-background hover:border-primary/25 hover:bg-muted/30',
                        !canEdit && 'cursor-not-allowed opacity-60',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-md border transition-colors',
                          skill.enabled
                            ? 'border-primary/20 bg-primary text-primary-foreground shadow-sm shadow-primary/15'
                            : 'border-border bg-muted text-muted-foreground',
                        )}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium leading-5">{skill.name}</span>
                          <Checkbox
                            checked={skill.enabled}
                            disabled={!canEdit}
                            onCheckedChange={(checked) => toggleSkill(skill.id, checked === true)}
                            aria-label={t('designer.agent.settings.enableSkill', { name: skill.name })}
                          />
                        </span>
                        <span className="mt-1 block text-[11px] leading-4 text-muted-foreground">
                          {skill.description}
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>

              <div className="flex items-start gap-2 rounded-md border border-blue-500/20 bg-blue-500/[0.06] p-3 text-xs text-muted-foreground">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <p className="leading-5">{t('designer.agent.settings.safetyNote')}</p>
              </div>
            </section>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border bg-muted/20 px-6 py-4">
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
                onSave(skills, model === '__auto' ? '' : model)
                onClose()
              }}
            >
              <WandSparkles className="h-4 w-4" />
              {t('designer.agent.settings.save')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
