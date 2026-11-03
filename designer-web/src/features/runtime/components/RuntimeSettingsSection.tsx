import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/common/components/ui/collapsible'
import { NumberInput } from '@/common/components/ui/number-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { Switch } from '@/common/components/ui/switch'
import { useProjectScreens } from '@/features/screens/hooks'
import { getErrorMessage } from '@/services/api'
import { RUNTIME_ACCESS_TOKEN_TTL_MINUTES, RUNTIME_REFRESH_TOKEN_TTL_DAYS } from '../constants/runtime.constants'
import { useRuntimeSettings, useUpdateRuntimeSettings } from '../hooks/useRuntimeAdmin'
import type { RuntimeRole, RuntimeSettingsPayload } from '../types/runtime.types'
import { RuntimeSectionHeader } from './RuntimeSectionHeader'

const FIRST_ROLE = '__first__'
const NO_LOGIN_SCREEN = '__none__'

export interface RuntimeSettingsSectionProps {
  projectId: string
  roles: RuntimeRole[]
  canManage: boolean
}

/**
 * The project's sign-in screen, self-registration, approval, the role of new
 * accounts and token lifetimes. Saved on change; the runtime applies them once
 * published. There is no built-in sign-in page: the project designs its own.
 */
export function RuntimeSettingsSection({ projectId, roles, canManage }: RuntimeSettingsSectionProps) {
  const { t } = useTranslation()
  const settingsQuery = useRuntimeSettings(projectId)
  const update = useUpdateRuntimeSettings(projectId)
  const screens = useProjectScreens(projectId).data ?? []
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
    <section className="space-y-3">
      <RuntimeSectionHeader title={t('runtime.access.settingsTitle')} />
      <Select
        value={settings.loginScreenId ?? NO_LOGIN_SCREEN}
        onValueChange={(value) => save({ loginScreenId: value === NO_LOGIN_SCREEN ? null : value })}
        disabled={disabled}
      >
        <SelectTrigger label={t('runtime.access.loginScreen')} className="h-8 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_LOGIN_SCREEN}>{t('runtime.access.noLoginScreen')}</SelectItem>
          {screens.map((screen) => (
            <SelectItem key={screen.id} value={screen.id}>
              {screen.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <SwitchRow
        id="runtime-allow-register"
        label={t('runtime.access.allowRegister')}
        checked={settings.allowRegister}
        disabled={disabled}
        onChange={(allowRegister) => save({ allowRegister })}
      />
      {settings.allowRegister && (
        <div className="space-y-3 border-l-2 border-border pl-3">
          <SwitchRow
            id="runtime-require-approval"
            label={t('runtime.access.requireApproval')}
            checked={settings.requireApproval}
            disabled={disabled}
            onChange={(requireApproval) => save({ requireApproval })}
          />
          <Select
            value={settings.defaultRoleId ?? FIRST_ROLE}
            onValueChange={(value) => save({ defaultRoleId: value === FIRST_ROLE ? null : value })}
            disabled={disabled}
          >
            <SelectTrigger label={t('runtime.access.defaultRole')} className="h-8 text-xs">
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
        </div>
      )}

      <Collapsible>
        <CollapsibleTrigger className="group flex w-full items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ChevronRight
            size={14}
            className="transition-transform group-data-[state=open]:rotate-90"
            aria-hidden="true"
          />
          {t('runtime.access.sessionSettings')}
          <span className="ml-auto font-normal tabular-nums">
            {settings.accessTokenTtlMinutes} {t('runtime.access.minutes')} · {settings.refreshTokenTtlDays}{' '}
            {t('runtime.access.days')}
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-3 pt-3">
          <TtlField
            key={`access:${settings.accessTokenTtlMinutes}`}
            label={t('runtime.access.accessTokenTtl')}
            unit={t('runtime.access.minutes')}
            range={RUNTIME_ACCESS_TOKEN_TTL_MINUTES}
            value={settings.accessTokenTtlMinutes}
            disabled={disabled}
            onSave={(accessTokenTtlMinutes) => save({ accessTokenTtlMinutes })}
          />
          <TtlField
            key={`refresh:${settings.refreshTokenTtlDays}`}
            label={t('runtime.access.refreshTokenTtl')}
            unit={t('runtime.access.days')}
            range={RUNTIME_REFRESH_TOKEN_TTL_DAYS}
            value={settings.refreshTokenTtlDays}
            disabled={disabled}
            onSave={(refreshTokenTtlDays) => save({ refreshTokenTtlDays })}
          />
        </CollapsibleContent>
      </Collapsible>
    </section>
  )
}

function SwitchRow({
  id,
  label,
  checked,
  disabled,
  onChange,
}: {
  id: string
  label: string
  checked: boolean
  disabled: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <p id={id} className="text-xs font-medium">
        {label}
      </p>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} aria-labelledby={id} />
    </div>
  )
}

/** Whole number within `range`, saved when the field loses focus. */
function TtlField({
  label,
  unit,
  range,
  value,
  disabled,
  onSave,
}: {
  label: string
  unit: string
  range: { min: number; max: number }
  value: number
  disabled: boolean
  onSave: (value: number) => void
}) {
  const [draft, setDraft] = useState(value)
  const commit = () => {
    const next = Math.min(range.max, Math.max(range.min, Math.round(draft)))
    setDraft(next)
    if (next !== value) onSave(next)
  }
  return (
    <NumberInput
      label={label}
      unit={unit}
      min={range.min}
      max={range.max}
      value={draft}
      disabled={disabled}
      onValueChange={setDraft}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit()
      }}
    />
  )
}
