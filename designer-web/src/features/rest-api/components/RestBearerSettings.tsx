import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import type { HttpApiAuth } from '@/features/datasources/services/http-api.service'
import { useRestTokenStatus } from '../hooks/useRestTokenStatus'
import { tokenPreview } from '../utils/rest-api-auth.utils'
import type { RestFunction } from '../types/rest-api.types'
import { RestCreateVariableDialog } from './RestCreateVariableDialog'
import { RestVariableSelect } from './RestVariableSelect'

/** Select value that stands for "no function" (Radix selects cannot hold an empty value). */
const NO_FUNCTION = '__no_function__'

/** Variable holding the token, the login and refresh functions, and the token status. */
export function RestBearerSettings({
  projectId,
  auth,
  functions,
  disabled,
  onChange,
}: {
  projectId: string
  auth: HttpApiAuth
  /** Saved functions that may be chosen: the open one is left out by the caller. */
  functions: readonly RestFunction[]
  disabled: boolean
  onChange: (patch: Partial<HttpApiAuth>) => void
}) {
  const { t } = useTranslation()
  const [creating, setCreating] = useState(false)
  const token = useRestTokenStatus(projectId, auth.variable)
  const preview = tokenPreview(token.data)
  const variable = auth.variable?.trim() ?? ''

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <span className="text-xs font-medium text-foreground">{t('restApi.auth.variableLabel')}</span>
        <div className="flex items-center gap-2">
          <RestVariableSelect
            projectId={projectId}
            value={variable}
            disabled={disabled}
            placeholder={t('restApi.auth.variablePlaceholder')}
            ariaLabel={t('restApi.auth.variableLabel')}
            className="flex-1"
            onChange={(name) => onChange({ variable: name })}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 shrink-0 gap-1.5"
            disabled={disabled}
            onClick={() => setCreating(true)}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t('restApi.auth.createVariable.action')}
          </Button>
        </div>
        <p className="text-2xs leading-4 text-muted-foreground">
          {variable ? (
            <TokenStatus loading={token.isLoading} failed={token.isError} preview={preview} />
          ) : (
            t('restApi.auth.variableHint')
          )}
        </p>
      </div>

      <FunctionField
        label={t('restApi.auth.loginLabel')}
        hint={t('restApi.auth.loginHint')}
        value={auth.loginFunction ?? ''}
        functions={functions}
        disabled={disabled}
        onChange={(name) => onChange({ loginFunction: name })}
      />
      <FunctionField
        label={t('restApi.auth.refreshLabel')}
        hint={t('restApi.auth.refreshHint')}
        value={auth.refreshFunction ?? ''}
        functions={functions}
        disabled={disabled}
        onChange={(name) => onChange({ refreshFunction: name })}
      />

      {creating && (
        <RestCreateVariableDialog
          projectId={projectId}
          onCreated={(name) => onChange({ variable: name })}
          onOpenChange={setCreating}
        />
      )}
    </div>
  )
}

function TokenStatus({ loading, failed, preview }: { loading: boolean; failed: boolean; preview: string | null }) {
  const { t } = useTranslation()
  if (loading) return <span>{t('restApi.auth.tokenLoading')}</span>
  if (failed) return <span className="text-destructive">{t('restApi.auth.tokenReadFailed')}</span>
  return preview ? (
    <span className="font-mono text-success">{t('restApi.auth.hasToken', { preview })}</span>
  ) : (
    <span>{t('restApi.auth.noToken')}</span>
  )
}

function FunctionField({
  label,
  hint,
  value,
  functions,
  disabled,
  onChange,
}: {
  label: string
  hint: string
  value: string
  functions: readonly RestFunction[]
  disabled: boolean
  onChange: (name: string) => void
}) {
  const { t } = useTranslation()
  const names = functions.map((item) => item.name)
  const missing = value !== '' && !names.includes(value)
  return (
    <div className="space-y-1.5">
      <span className="text-xs font-medium text-foreground">{label}</span>
      <Select value={value || NO_FUNCTION} onValueChange={(next) => onChange(next === NO_FUNCTION ? '' : next)}>
        <SelectTrigger aria-label={label} disabled={disabled} className="h-8 min-w-0 font-mono text-xs">
          <SelectValue placeholder={t('restApi.auth.functionPlaceholder')} />
        </SelectTrigger>
        <SelectContent className="rounded-xl">
          <SelectItem value={NO_FUNCTION} className="rounded-lg text-xs text-muted-foreground">
            {t('restApi.auth.noFunction')}
          </SelectItem>
          {missing && (
            <SelectItem value={value} className="rounded-lg font-mono text-xs">
              {value}
            </SelectItem>
          )}
          {names.map((name) => (
            <SelectItem key={name} value={name} className="rounded-lg font-mono text-xs">
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-2xs leading-4 text-muted-foreground">{hint}</p>
    </div>
  )
}
