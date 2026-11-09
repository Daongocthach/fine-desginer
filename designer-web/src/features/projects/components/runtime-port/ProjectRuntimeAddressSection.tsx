import { useState } from 'react'
import { Check, Copy, ExternalLink, Globe, RotateCcw, Save } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { toast } from '@/common/components/ui/sonner'
import { paths } from '@/constants/routes'
import { copyText } from '@/features/settings/utils/clipboard'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { useProjectRuntimePort, useSetProjectRuntimePort } from '../../hooks/useProjectRuntimePort'
import type { Project } from '../../types'
import { runtimePublicUrl } from '../../utils/runtime-port.utils'

interface ProjectRuntimeAddressSectionProps {
  project: Project
  className?: string
}

export function ProjectRuntimeAddressSection({ project, className }: ProjectRuntimeAddressSectionProps) {
  const { t } = useTranslation()
  const { data: portConfig, isLoading } = useProjectRuntimePort(project.id)
  const setPortMutation = useSetProjectRuntimePort(project.id)
  const [userPortInput, setUserPortInput] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const activePort = portConfig ? portConfig.runtimePort : project.runtimePort
  const currentProject = { ...project, runtimePort: activePort }
  const portInput = userPortInput ?? (activePort != null ? String(activePort) : '')

  const currentUrl =
    activePort != null
      ? runtimePublicUrl(currentProject)
      : typeof window !== 'undefined'
        ? `${window.location.origin}${paths.runtime(project.id)}`
        : paths.runtime(project.id)

  const handleCopy = async () => {
    const success = await copyText(currentUrl)
    if (success) {
      setCopied(true)
      toast.success(t('projects.runtimePort.copied'))
      setTimeout(() => setCopied(false), 2000)
    } else {
      toast.error(t('projects.runtimePort.copyFailed'))
    }
  }

  const handleSave = async () => {
    const trimmed = portInput.trim()
    const portNumber = Number(trimmed)
    if (!trimmed || isNaN(portNumber) || !Number.isInteger(portNumber)) {
      toast.error(t('projects.runtimePort.invalidPort'))
      return
    }
    try {
      await setPortMutation.mutateAsync({ projectId: project.id, port: portNumber })
      setUserPortInput(null)
      toast.success(t('projects.runtimePort.saveSuccess'))
    } catch (error) {
      toast.error(getErrorMessage(error, t('projects.runtimePort.updateFailed')))
    }
  }

  const handleUnassign = async () => {
    try {
      await setPortMutation.mutateAsync({ projectId: project.id, port: null })
      setUserPortInput('')
      toast.success(t('projects.runtimePort.unassignSuccess'))
    } catch (error) {
      toast.error(getErrorMessage(error, t('projects.runtimePort.updateFailed')))
    }
  }

  const isFeatureEnabled = portConfig?.first != null && portConfig?.last != null
  const isSaving = setPortMutation.isPending
  const currentPortStr = activePort != null ? String(activePort) : ''
  const isDirty = portInput.trim() !== currentPortStr
  const canSave = !isSaving && portInput.trim().length > 0 && isDirty
  const canUnassign = !isSaving && activePort != null

  return (
    <div className={cn('min-w-0 rounded-xl border border-border bg-card p-3.5 text-card-foreground space-y-3', className)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Globe size={16} className="text-primary shrink-0" aria-hidden="true" />
          <h4 className="text-sm font-semibold text-foreground">{t('projects.runtimePort.sectionTitle')}</h4>
        </div>
        {activePort != null && (
          <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-primary/10 text-primary font-medium">
            :{activePort}
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">{t('projects.runtimePort.currentUrl')}</Label>
        <div className="flex items-center gap-1.5">
          <div className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-input bg-muted/40 font-mono text-xs text-foreground truncate select-all">
            {currentUrl}
          </div>
          <SimpleTooltip content={t('projects.runtimePort.copy')}>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={() => void handleCopy()}
              aria-label={t('projects.runtimePort.copy')}
            >
              {copied ? <Check size={14} className="text-success" /> : <Copy size={14} />}
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content={t('projects.runtimePort.open')}>
            <Button asChild type="button" variant="outline" size="icon" className="h-8 w-8 shrink-0">
              <a
                href={currentUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t('projects.runtimePort.open')}
              >
                <ExternalLink size={14} />
              </a>
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      {!isLoading && isFeatureEnabled && (
        <div className="pt-2 border-t border-border/70 space-y-2">
          <Label htmlFor={`runtime-port-input-${project.id}`} className="text-xs font-medium text-foreground">
            {t('projects.runtimePort.portLabel')}
          </Label>
          <div className="flex items-center gap-2">
            <Input
              id={`runtime-port-input-${project.id}`}
              type="number"
              min={portConfig.first ?? 1024}
              max={portConfig.last ?? 65535}
              placeholder={t('projects.runtimePort.portPlaceholder', {
                first: portConfig.first,
                last: portConfig.last,
              })}
              value={portInput}
              onChange={(e) => setUserPortInput(e.target.value)}
              className="h-8 font-mono text-xs"
              disabled={isSaving}
            />
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1.5 shrink-0"
              disabled={!canSave}
              onClick={() => void handleSave()}
            >
              <Save size={13} aria-hidden="true" />
              <span>{isSaving ? t('projects.runtimePort.saving') : t('projects.runtimePort.save')}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 shrink-0 text-muted-foreground hover:text-destructive hover:border-destructive/30"
              disabled={!canUnassign}
              onClick={() => void handleUnassign()}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>{t('projects.runtimePort.unassign')}</span>
            </Button>
          </div>
          <p className="text-3xs text-muted-foreground">
            {t('projects.runtimePort.portRangeHint', {
              first: portConfig.first,
              last: portConfig.last,
            })}
          </p>
        </div>
      )}
    </div>
  )
}
