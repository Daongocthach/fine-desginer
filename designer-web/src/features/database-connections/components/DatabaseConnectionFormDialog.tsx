import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronRight, KeyRound, Loader2, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useForm, useWatch, type FieldErrors } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/common/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Switch } from '@/common/components/ui/switch'
import { FormErrorAlert } from '@/common/components/form/FormErrorAlert'
import { useFieldError } from '@/common/components/form/useFieldError'
import { confirmDialog } from '@/common/components/feedback'
import { extractErrorCode } from '@/services/api'
import { cn } from '@/utils/cn'
import { DATABASE_TYPE_LABELS, DATABASE_TYPES } from '../constants'
import { useCreateDatabaseConnection, useDatabaseConnectionFormDatabases, useUpdateDatabaseConnection } from '../hooks'
import {
  createDatabaseConnectionSchema,
  DATABASE_LIST_FIELD_NAMES,
  DatabaseConnectionFormValues,
  GENERAL_STEP_FIELDS,
} from '../schemas'
import { DatabaseConnection, DatabaseListResult, DatabaseType } from '../types'
import { databaseTestErrorKey, getDatabaseConnectionErrorMessage } from '../utils/database-connection-errors'
import {
  toCreatePayload,
  toDatabaseListPayload,
  toFormValues,
  toUpdatePayload,
} from '../utils/database-connection.mapper'
import { nextPortForType, serverFingerprint } from '../utils/database-connection.utils'
import { DatabasePasswordField } from './DatabasePasswordField'

interface DatabaseConnectionFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  connection: DatabaseConnection | null
}

type FormStep = 1 | 2

/** Database list loaded for one set of server settings. */
type DatabaseListState = {
  fingerprint: string
  result?: DatabaseListResult
  error?: string
}

const STEPS: FormStep[] = [1, 2]

function StepIndicator({ step }: { step: FormStep }) {
  const { t } = useTranslation()
  const labels: Record<FormStep, string> = {
    1: t('databaseConnections.form.stepGeneral'),
    2: t('databaseConnections.form.stepServer'),
  }
  return (
    <ol className="flex items-center gap-2" aria-label={t('databaseConnections.form.stepsLabel')}>
      {STEPS.map((item, index) => {
        const done = item < step
        const current = item === step
        return (
          <li key={item} className="flex min-w-0 flex-1 items-center gap-2">
            <span
              aria-current={current ? 'step' : undefined}
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                current && 'border-primary bg-primary text-primary-foreground',
                done && 'border-primary text-primary',
                !current && !done && 'text-muted-foreground',
              )}
            >
              {done ? <Check className="size-3.5" /> : item}
            </span>
            <span className={cn('truncate text-sm', current ? 'font-medium text-foreground' : 'text-muted-foreground')}>
              {labels[item]}
            </span>
            {index < STEPS.length - 1 && <span aria-hidden="true" className="h-px flex-1 bg-border" />}
          </li>
        )
      })}
    </ol>
  )
}

function DatabaseConnectionForm({
  projectId,
  connection,
  onClose,
  onStateChange,
}: {
  projectId: string
  connection: DatabaseConnection | null
  onClose: () => void
  onStateChange: (state: { isDirty: boolean; isSaving: boolean }) => void
}) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const isEdit = Boolean(connection)
  const schema = useMemo(() => createDatabaseConnectionSchema(isEdit ? 'edit' : 'create'), [isEdit])
  const listSchema = useMemo(
    () =>
      schema.pick({
        type: true,
        host: true,
        port: true,
        username: true,
        password: true,
        tlsEnabled: true,
        tlsVerifyCertificate: true,
        connectTimeoutSeconds: true,
      }),
    [schema],
  )

  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    trigger,
    setError,
    clearErrors,
    getFieldState,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<DatabaseConnectionFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(connection),
    mode: 'onTouched',
  })

  const [step, setStep] = useState<FormStep>(1)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [manualDatabase, setManualDatabase] = useState(false)
  const previousTypeRef = useRef<DatabaseType>(connection?.type ?? 'POSTGRESQL')

  const createMutation = useCreateDatabaseConnection(projectId)
  const updateMutation = useUpdateDatabaseConnection(projectId)
  const listMutation = useDatabaseConnectionFormDatabases(projectId)

  const isSaving = isSubmitting || createMutation.isPending || updateMutation.isPending

  useEffect(() => {
    onStateChange({ isDirty, isSaving })
  }, [isDirty, isSaving, onStateChange])

  useEffect(() => {
    return () => {
      listMutation.reset()
      createMutation.reset()
      updateMutation.reset()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const watched = useWatch({ control, name: DATABASE_LIST_FIELD_NAMES })
  const fingerprint = useMemo(
    () => serverFingerprint(getValues()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [watched],
  )

  const [listState, setListState] = useState<DatabaseListState | null>(null)
  const visibleList = listState?.fingerprint === fingerprint ? listState : null
  const loadedDatabases = visibleList?.result?.success ? visibleList.result.databases : null
  const isStaleList = Boolean(listState?.result?.success) && !visibleList

  const tlsEnabled = useWatch({ control, name: 'tlsEnabled' })
  const tlsVerifyCertificate = useWatch({ control, name: 'tlsVerifyCertificate' })
  const databaseName = useWatch({ control, name: 'databaseName' })

  const databaseOptions = useMemo(() => {
    const names = loadedDatabases ?? []
    return databaseName && !names.includes(databaseName) ? [databaseName, ...names] : names
  }, [loadedDatabases, databaseName])

  /**
   * Loads the databases of the server settings. `silent` (automatic load)
   * skips when a field is not valid yet instead of showing its error.
   */
  const loadDatabases = useCallback(
    async ({ silent }: { silent: boolean }) => {
      if (listMutation.isPending) return
      if (silent) {
        if (!listSchema.safeParse(getValues()).success) return
      } else if (!(await trigger(DATABASE_LIST_FIELD_NAMES))) {
        if (getFieldState('connectTimeoutSeconds').invalid) setAdvancedOpen(true)
        return
      }

      const values = getValues()
      const started = serverFingerprint(values)
      // A response is shown only if the server settings did not change meanwhile.
      const isCurrent = () => serverFingerprint(getValues()) === started
      listMutation.mutate(
        { connectionId: connection?.id, payload: toDatabaseListPayload(values) },
        {
          onSuccess: (result) => {
            if (!isCurrent()) return
            setListState({ fingerprint: started, result })
            if (!result.success) return
            setManualDatabase(false)
            const current = getValues('databaseName')
            if (!current && result.databases.length === 1) {
              setValue('databaseName', result.databases[0], {
                shouldDirty: true,
                shouldValidate: true,
              })
            }
          },
          onError: (error) => {
            if (!isCurrent()) return
            setListState({
              fingerprint: started,
              error: getDatabaseConnectionErrorMessage(t, error, 'databaseConnections.form.databasesLoadFailed'),
            })
          },
        },
      )
    },
    [connection?.id, getFieldState, getValues, listMutation, listSchema, setValue, t, trigger],
  )

  const goToServerStep = async () => {
    if (!(await trigger(GENERAL_STEP_FIELDS))) return
    setStep(2)
    // Editing: the saved password is enough to list the databases right away.
    if (isEdit && !listState) void loadDatabases({ silent: true })
  }

  const onSubmit = async (values: DatabaseConnectionFormValues) => {
    try {
      if (isEdit && connection) {
        await updateMutation.mutateAsync({
          id: connection.id,
          payload: toUpdatePayload(values),
        })
        toast.success(t('databaseConnections.toast.updated'))
      } else {
        await createMutation.mutateAsync(toCreatePayload(values))
        toast.success(t('databaseConnections.toast.created'))
      }
      onClose()
    } catch (error: unknown) {
      const code = extractErrorCode(error)
      if (code === 'DATABASE_CONNECTION_NAME_TAKEN') {
        setStep(1)
        setError('name', {
          message: t('databaseConnections.errors.DATABASE_CONNECTION_NAME_TAKEN'),
        })
      } else {
        setError('root.server', {
          message: getDatabaseConnectionErrorMessage(t, error, 'databaseConnections.loadError'),
        })
      }
    }
  }

  const onInvalid = (invalid: FieldErrors<DatabaseConnectionFormValues>) => {
    if (GENERAL_STEP_FIELDS.some((field) => invalid[field])) setStep(1)
    // Advanced settings open by themselves when one of them is invalid.
    if (invalid.connectTimeoutSeconds) setAdvancedOpen(true)
  }

  // Enter on step 1 moves to the next step instead of saving.
  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    if (step === 1) {
      event.preventDefault()
      void goToServerStep()
      return
    }
    void handleSubmit(onSubmit, onInvalid)(event)
  }

  const listResult = visibleList?.result
  const databaseStatus = (() => {
    if (listMutation.isPending) {
      return { tone: 'muted', text: t('databaseConnections.form.databasesLoading') } as const
    }
    if (visibleList?.error) return { tone: 'error', text: visibleList.error } as const
    if (listResult && !listResult.success) {
      return {
        tone: 'error',
        text: t('databaseConnections.form.databasesFailed', {
          message: t(databaseTestErrorKey(listResult.errorCode)),
        }),
      } as const
    }
    if (listResult?.success) {
      return listResult.databases.length === 0
        ? ({ tone: 'warning', text: t('databaseConnections.form.databasesEmpty') } as const)
        : ({
            tone: 'success',
            text: t('databaseConnections.form.databasesLoaded', {
              count: listResult.databases.length,
              duration: listResult.durationMs,
            }),
          } as const)
    }
    if (isStaleList) {
      return { tone: 'warning', text: t('databaseConnections.form.databasesStale') } as const
    }
    return { tone: 'muted', text: t('databaseConnections.form.databasesHint') } as const
  })()

  return (
    <form onSubmit={handleFormSubmit} className="space-y-4" noValidate>
      <StepIndicator step={step} />

      {errors.root?.server?.message && <FormErrorAlert message={errors.root.server.message} />}

      {step === 1 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="db-name" required>
              {t('databaseConnections.form.name')}
            </Label>
            <Input id="db-name" maxLength={150} autoFocus {...register('name')} aria-invalid={Boolean(errors.name)} />
            {errors.name && <p className="text-xs text-destructive">{fieldError(errors.name)}</p>}
          </div>

          <div className="space-y-1">
            <Label htmlFor="db-type">{t('databaseConnections.form.type')}</Label>
            <Controller
              control={control}
              name="type"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={(val: DatabaseType) => {
                    field.onChange(val)
                    setValue('port', nextPortForType(previousTypeRef.current, val, getValues('port')), {
                      shouldValidate: true,
                      shouldDirty: true,
                    })
                    previousTypeRef.current = val
                  }}
                >
                  <SelectTrigger id="db-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DATABASE_TYPES.map((dt) => (
                      <SelectItem key={dt} value={dt}>
                        {DATABASE_TYPE_LABELS[dt]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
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
              <p className="text-xs text-muted-foreground">{t('databaseConnections.form.hostHint')}</p>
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
                  onBlur: () => {
                    if (!visibleList) void loadDatabases({ silent: true })
                  },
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
                onClick={() => setManualDatabase((value) => !value)}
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
                onClick={() => void loadDatabases({ silent: false })}
                disabled={listMutation.isPending || isSaving}
              >
                {listMutation.isPending ? (
                  <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="mr-1.5 size-3.5" />
                )}
                {t('databaseConnections.form.loadDatabases')}
              </Button>
            </div>
            <p
              id="db-databaseName-status"
              role={databaseStatus.tone === 'error' ? 'alert' : 'status'}
              className={cn(
                'text-xs',
                databaseStatus.tone === 'muted' && 'text-muted-foreground',
                databaseStatus.tone === 'success' && 'text-emerald-600 dark:text-emerald-400',
                databaseStatus.tone === 'warning' && 'text-amber-600 dark:text-amber-400',
                databaseStatus.tone === 'error' && 'text-destructive',
              )}
            >
              {databaseStatus.text}
            </p>
            {errors.databaseName && <p className="text-xs text-destructive">{fieldError(errors.databaseName)}</p>}
          </div>

          {/* Advanced settings */}
          <div className="rounded-xl border">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setAdvancedOpen((v) => !v)}
              className="w-full justify-between rounded-xl px-3 font-medium"
              aria-expanded={advancedOpen}
              aria-controls="db-advanced-panel"
            >
              <span>{t('databaseConnections.form.advanced')}</span>
              {advancedOpen ? (
                <ChevronDown className="size-4 text-muted-foreground" />
              ) : (
                <ChevronRight className="size-4 text-muted-foreground" />
              )}
            </Button>

            {advancedOpen && (
              <div id="db-advanced-panel" className="space-y-3 border-t p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <Label htmlFor="db-tls">{t('databaseConnections.form.tls')}</Label>
                    <p className="text-xs text-muted-foreground">{t('databaseConnections.form.tlsHint')}</p>
                  </div>
                  <Controller
                    control={control}
                    name="tlsEnabled"
                    render={({ field }) => (
                      <Switch
                        id="db-tls"
                        checked={field.value}
                        onCheckedChange={(checked) => {
                          field.onChange(checked)
                          if (checked) setValue('tlsVerifyCertificate', true, { shouldDirty: true })
                        }}
                      />
                    )}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 border-t pt-3">
                  <div className="space-y-0.5">
                    <Label htmlFor="db-tls-verify" className={!tlsEnabled ? 'text-muted-foreground' : ''}>
                      {t('databaseConnections.form.tlsVerify')}
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      {tlsEnabled && !tlsVerifyCertificate
                        ? t('databaseConnections.form.tlsNoVerifyHint')
                        : t('databaseConnections.form.tlsVerifyHint')}
                    </p>
                  </div>
                  <Controller
                    control={control}
                    name="tlsVerifyCertificate"
                    render={({ field }) => (
                      <Switch
                        id="db-tls-verify"
                        disabled={!tlsEnabled}
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    )}
                  />
                </div>

                <div className="space-y-1 border-t pt-3">
                  <Label htmlFor="db-timeout">{t('databaseConnections.form.connectTimeout')}</Label>
                  <Input
                    id="db-timeout"
                    type="number"
                    min={1}
                    max={60}
                    {...register('connectTimeoutSeconds', { valueAsNumber: true })}
                    aria-invalid={Boolean(errors.connectTimeoutSeconds)}
                  />
                  <p className="text-xs text-muted-foreground">{t('databaseConnections.form.connectTimeoutHint')}</p>
                  {errors.connectTimeoutSeconds && (
                    <p className="text-xs text-destructive">{fieldError(errors.connectTimeoutSeconds)}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <DialogFooter className="flex-col gap-2 pt-2 sm:flex-row">
        {step === 1 ? (
          <>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('databaseConnections.form.cancel')}
            </Button>
            <Button type="submit">
              {t('databaseConnections.form.next')}
              <ArrowRight className="ml-1.5 size-3.5" />
            </Button>
          </>
        ) : (
          <>
            <Button type="button" variant="outline" onClick={() => setStep(1)} disabled={isSaving}>
              <ArrowLeft className="mr-1.5 size-3.5" />
              {t('databaseConnections.form.back')}
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? (
                <>
                  <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                  {t('databaseConnections.form.saving')}
                </>
              ) : isEdit ? (
                t('databaseConnections.form.saveChanges')
              ) : (
                t('databaseConnections.form.save')
              )}
            </Button>
          </>
        )}
      </DialogFooter>
    </form>
  )
}

export function DatabaseConnectionFormDialog({
  open,
  onOpenChange,
  projectId,
  connection,
}: DatabaseConnectionFormDialogProps) {
  const { t } = useTranslation()
  const formStateRef = useRef({ isDirty: false, isSaving: false })

  const handleOpenChange = async (nextOpen: boolean) => {
    if (!nextOpen) {
      if (formStateRef.current.isSaving) {
        return
      }
      if (formStateRef.current.isDirty) {
        if (!(await confirmDialog({ message: t('databaseConnections.form.discardConfirm'), destructive: true }))) {
          return
        }
      }
    }
    onOpenChange(nextOpen)
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => void handleOpenChange(nextOpen)}>
      <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {connection ? t('databaseConnections.form.editTitle') : t('databaseConnections.form.createTitle')}
          </DialogTitle>
          <DialogDescription>{t('databaseConnections.form.description')}</DialogDescription>
        </DialogHeader>

        {open && (
          <DatabaseConnectionForm
            key={connection?.id ?? 'new'}
            projectId={projectId}
            connection={connection}
            onClose={() => onOpenChange(false)}
            onStateChange={(state) => {
              formStateRef.current = state
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
