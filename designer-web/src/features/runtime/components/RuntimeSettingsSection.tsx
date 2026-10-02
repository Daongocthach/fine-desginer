import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { Switch } from '@/common/components/ui/switch'
import { paths } from '@/constants/routes'
import { getErrorMessage } from '@/services/api'
import { useRuntimeSettings, useUpdateRuntimeSettings } from '../hooks/useRuntimeAdmin'
import type { RuntimeAuthMode, RuntimeRole, RuntimeSettingsPayload } from '../types/runtime.types'

const MODES: readonly RuntimeAuthMode[] = ['DESIGNER', 'PROJECT', 'PUBLIC']
const FIRST_ROLE = '__first__'

export interface RuntimeSettingsSectionProps {
  projectId: string
  roles: RuntimeRole[]
  canManage: boolean
}

/** Runtime sign-in mode, self-registration and the role of new accounts. Saved on change. */
export function RuntimeSettingsSection({ projectId, roles, canManage }: RuntimeSettingsSectionProps) {
  const { t } = useTranslation()
  const settingsQuery = useRuntimeSettings(projectId)
  const update = useUpdateRuntimeSettings(projectId)
  const settings = settingsQuery.data

  const save = (payload: RuntimeSettingsPayload) =>
    update.mutate(payload, {
      onSuccess: () => toast.success(t('runtime.access.settingsSaved')),
      onError: (error) => toast.error(getErrorMessage(error, t('runtime.access.saveFailed'))),
    })

  if (settingsQuery.isError)
    return (
      <p role="alert" className="text-sm text-destructive">
        {getErrorMessage(settingsQuery.error, t('runtime.access.loadError'))}
      </p>
    )
  if (!settings)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t('runtime.access.loading')}
      </p>
    )

  const disabled = !canManage || update.isPending
  return (
    <section className="space-y-4 rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{t('runtime.access.settingsTitle')}</h3>
          <p className="text-xs text-muted-foreground">{t('runtime.access.settingsDescription')}</p>
        </div>
        <Button asChild variant="outline" size="sm" className="gap-1.5">
          <a href={paths.runtime(projectId)} target="_blank" rel="noreferrer">
            <ExternalLink size={14} aria-hidden="true" />
            {t('runtime.access.openRuntime')}
          </a>
        </Button>
      </div>

      <Select
        value={settings.mode}
        onValueChange={(mode) => save({ mode: mode as RuntimeAuthMode })}
        disabled={disabled}
      >
        <SelectTrigger label={t('runtime.access.mode')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {MODES.map((mode) => (
            <SelectItem key={mode} value={mode}>
              {t(`runtime.access.modes.${mode}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs leading-relaxed text-muted-foreground">{t(`runtime.access.modeHints.${settings.mode}`)}</p>

      {settings.mode !== 'DESIGNER' && (
        <>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p id="runtime-allow-register" className="text-sm font-medium">
                {t('runtime.access.allowRegister')}
              </p>
              <p className="text-xs text-muted-foreground">{t('runtime.access.allowRegisterHint')}</p>
            </div>
            <Switch
              checked={settings.allowRegister}
              onCheckedChange={(allowRegister) => save({ allowRegister })}
              disabled={disabled}
              aria-labelledby="runtime-allow-register"
            />
          </div>
          {settings.allowRegister && (
            <Select
              value={settings.defaultRoleId ?? FIRST_ROLE}
              onValueChange={(value) => save({ defaultRoleId: value === FIRST_ROLE ? null : value })}
              disabled={disabled}
            >
              <SelectTrigger label={t('runtime.access.defaultRole')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={FIRST_ROLE}>{t('runtime.access.firstRole')}</SelectItem>
                {roles.map((role) => (
                  <SelectItem key={role.id} value={role.id}>
                    {role.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </>
      )}
    </section>
  )
}
