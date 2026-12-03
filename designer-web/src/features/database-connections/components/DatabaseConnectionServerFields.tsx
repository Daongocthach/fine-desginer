import { KeyRound, RefreshCw } from 'lucide-react'
import { Controller, type UseFormReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Spinner } from '@/common/components/ui/spinner'
import { useFieldError } from '@/common/components/form/useFieldError'
import { cn } from '@/utils/cn'
import type { DatabaseConnectionFormValues } from '../schemas'
import type { DatabaseConnection } from '../types'
import { DatabasePasswordField } from './DatabasePasswordField'
import type { DatabaseStatus } from './DatabaseConnectionFormDialog.utils'

interface DatabaseConnectionServerFieldsProps {
  form: UseFormReturn<DatabaseConnectionFormValues>
  isEdit: boolean
  connection: DatabaseConnection | null
  manualDatabase: boolean
  onToggleManualDatabase: () => void
  databaseOptions: string[]
  databaseStatus: DatabaseStatus
  isLoadingDatabases: boolean
  isSaving: boolean
  onPasswordBlur: () => void
  onLoadDatabases: () => void
}

/** Step 2 fields: host, port, credentials and the database picker. */
export function DatabaseConnectionServerFields({
  form,
  isEdit,
  connection,
  manualDatabase,
  onToggleManualDatabase,
  databaseOptions,
  databaseStatus,
  isLoadingDatabases,
  isSaving,
  onPasswordBlur,
  onLoadDatabases,
}: DatabaseConnectionServerFieldsProps) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const {
    register,
    control,
    clearErrors,
    formState: { errors },
  } = form
  return (
    <>
      {/* Host and port */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="db-host" required>
            {t('databaseConnections.form.host')}
          </Label>
          <Input
            id="db-host"
            className="font-mono text-sm"
            autoComplete="off"
            autoFocus
            spellCheck={false}
            placeholder="192.168.1.10"
            {...register('host')}
            aria-invalid={Boolean(errors.host)}
          />
          {errors.host && <p className="text-xs text-destructive">{fieldError(errors.host)}</p>}
        </div>

        <div className="space-y-1">
          <Label htmlFor="db-port" required>
            {t('databaseConnections.form.port')}
          </Label>
          <Input
            id="db-port"
            type="number"
            inputMode="numeric"
            min={1}
            max={65535}
            {...register('port', { valueAsNumber: true })}
            aria-invalid={Boolean(errors.port)}
          />
          {errors.port && <p className="text-xs text-destructive">{fieldError(errors.port)}</p>}
        </div>
      </div>

      {/* Username and password */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="db-username" required>
            {t('databaseConnections.form.username')}
          </Label>
          <Input
            id="db-username"
            autoComplete="off"
            spellCheck={false}
            placeholder="sa"
            {...register('username')}
            aria-describedby="db-username-hint"
            aria-invalid={Boolean(errors.username)}
          />
          {errors.username && <p className="text-xs text-destructive">{fieldError(errors.username)}</p>}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="db-password" required={!isEdit}>
              {t('databaseConnections.form.password')}
            </Label>
            {isEdit && connection?.hasPassword && (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <KeyRound className="size-3 text-success" />
                {t('databaseConnections.form.passwordSaved')}
              </span>
            )}
          </div>
          <DatabasePasswordField
            id="db-password"
            {...register('password', {
              onBlur: onPasswordBlur,
            })}
            aria-describedby={isEdit ? 'db-password-hint' : undefined}
            aria-invalid={Boolean(errors.password)}
          />
          {errors.password && <p className="text-xs text-destructive">{fieldError(errors.password)}</p>}
        </div>
      </div>
      <p id="db-username-hint" className="-mt-2 text-xs text-muted-foreground">
        {t('databaseConnections.form.usernameHint')}
        {isEdit && (
          <>
            {' '}
            <span id="db-password-hint">{t('databaseConnections.form.passwordSavedHint')}</span>
          </>
        )}
      </p>

      {/* Database: picked from the server's list, or typed */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="db-databaseName" required>
            {t('databaseConnections.form.databaseName')}
          </Label>
          <Button
            type="button"
            variant="link"
            size="xs"
            className="h-auto p-0 text-xs"
            onClick={onToggleManualDatabase}
          >
            {manualDatabase
              ? t('databaseConnections.form.databasePickFromList')
              : t('databaseConnections.form.databaseManualEntry')}
          </Button>
        </div>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            {manualDatabase ? (
              <Input
                id="db-databaseName"
                autoComplete="off"
                spellCheck={false}
                {...register('databaseName')}
                aria-describedby="db-databaseName-status"
                aria-invalid={Boolean(errors.databaseName)}
              />
            ) : (
              <Controller
                control={control}
                name="databaseName"
                render={({ field }) => (
                  <Select
                    value={field.value || undefined}
                    onValueChange={(value) => {
                      // Radix reports '' when the options change under the hidden native select.
                      if (!value) return
                      field.onChange(value)
                      clearErrors('databaseName')
                    }}
                    disabled={databaseOptions.length === 0}
                  >
                    <SelectTrigger
                      id="db-databaseName"
                      className="w-full"
                      aria-describedby="db-databaseName-status"
                      aria-invalid={Boolean(errors.databaseName)}
                      onBlur={field.onBlur}
                    >
                      <SelectValue placeholder={t('databaseConnections.form.databasePlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      {databaseOptions.map((name) => (
                        <SelectItem key={name} value={name}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => onLoadDatabases()}
            disabled={isLoadingDatabases || isSaving}
          >
            {isLoadingDatabases ? <Spinner className="mr-1.5 size-3.5" /> : <RefreshCw className="mr-1.5 size-3.5" />}
            {t('databaseConnections.form.loadDatabases')}
          </Button>
        </div>
        <p
          id="db-databaseName-status"
          role={databaseStatus.tone === 'error' ? 'alert' : 'status'}
          className={cn(
            'text-xs',
            databaseStatus.tone === 'muted' && 'text-muted-foreground',
            databaseStatus.tone === 'success' && 'text-success',
            databaseStatus.tone === 'warning' && 'text-warning',
            databaseStatus.tone === 'error' && 'text-destructive',
          )}
        >
          {databaseStatus.text}
        </p>
        {errors.databaseName && <p className="text-xs text-destructive">{fieldError(errors.databaseName)}</p>}
      </div>
    </>
  )
}
