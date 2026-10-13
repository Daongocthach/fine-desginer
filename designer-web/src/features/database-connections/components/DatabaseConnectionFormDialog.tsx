import {
  ChevronDown,
  ChevronRight,
  KeyRound,
  Loader2,
  PlugZap,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/common/components/ui/select'
import { Switch } from '@/common/components/ui/switch'
import { FormErrorAlert } from '@/common/components/form/FormErrorAlert'
import { extractErrorCode } from '@/services/api'
import {
  DATABASE_TYPE_LABELS,
  DATABASE_TYPES,
} from '../constants'
import {
  useCreateDatabaseConnection,
  useDatabaseConnectionFormTest,
  useUpdateDatabaseConnection,
} from '../hooks'
import {
  createDatabaseConnectionSchema,
  DatabaseConnectionFormValues,
  TEST_FIELD_NAMES,
} from '../schemas'
import {
  DatabaseConnection,
  DatabaseConnectionTestResult,
  DatabaseType,
} from '../types'
import {
  databaseTestErrorKey,
  getDatabaseConnectionErrorMessage,
} from '../utils/database-connection-errors'
import {
  toCreatePayload,
  toDraftTestPayload,
  toFormValues,
  toTestOverridePayload,
  toUpdatePayload,
} from '../utils/database-connection.mapper'
import {
  connectionFingerprint,
  nextPortForType,
} from '../utils/database-connection.utils'
import { DatabasePasswordField } from './DatabasePasswordField'
import { confirmDialog } from '@/common/components/feedback'

interface DatabaseConnectionFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  connection: DatabaseConnection | null
}

type FormTestState = {
  fingerprint: string
  result?: DatabaseConnectionTestResult
  error?: string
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
  const isEdit = Boolean(connection)
  const schema = useMemo(
    () => createDatabaseConnectionSchema(isEdit ? 'edit' : 'create'),
    [isEdit],
  )

  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    trigger,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<DatabaseConnectionFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(connection),
    mode: 'onTouched',
  })

  const [advancedOpen, setAdvancedOpen] = useState(false)
  const previousTypeRef = useRef<DatabaseType>(connection?.type ?? 'POSTGRESQL')

  const createMutation = useCreateDatabaseConnection(projectId)
  const updateMutation = useUpdateDatabaseConnection(projectId)
  const testMutation = useDatabaseConnectionFormTest(projectId)

  const isSaving = isSubmitting || createMutation.isPending || updateMutation.isPending

  useEffect(() => {
    onStateChange({ isDirty, isSaving })
  }, [isDirty, isSaving, onStateChange])

  // Open advanced accordion automatically if timeout has error
  useEffect(() => {
    if (errors.connectTimeoutSeconds) {
      setAdvancedOpen(true)
    }
  }, [errors.connectTimeoutSeconds])

  const watched = useWatch({ control, name: TEST_FIELD_NAMES })
  const fingerprint = useMemo(
    () =>
      connectionFingerprint({
        name: getValues('name') || '',
        type: watched[0] as DatabaseType,
        host: watched[1] as string,
        port: watched[2] as number,
        databaseName: watched[3] as string,
        username: watched[4] as string,
        password: watched[5] as string,
        tlsEnabled: watched[6] as boolean,
        tlsVerifyCertificate: watched[7] as boolean,
        connectTimeoutSeconds: watched[8] as number,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [watched],
  )
  const fingerprintRef = useRef(fingerprint)
  fingerprintRef.current = fingerprint

  const [testState, setTestState] = useState<FormTestState | null>(null)
  const visibleTest = testState?.fingerprint === fingerprint ? testState : null

  const tlsEnabled = useWatch({ control, name: 'tlsEnabled' })

  // Clean mutations on unmount
  useEffect(() => {
    return () => {
      testMutation.reset()
      createMutation.reset()
      updateMutation.reset()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleRunTest = async () => {
    if (testMutation.isPending || isSaving) return
    const valid = await trigger(TEST_FIELD_NAMES)
    if (!valid) return

    const values = getValues()
    const started = fingerprintRef.current
    setTestState(null)

    testMutation.mutate(
      isEdit && connection
        ? {
            kind: 'saved',
            id: connection.id,
            payload: toTestOverridePayload(values),
          }
        : {
            kind: 'draft',
            payload: toDraftTestPayload(values),
          },
      {
        onSuccess: (result) => {
          if (fingerprintRef.current === started) {
            setTestState({ fingerprint: started, result })
          }
        },
        onError: (error) => {
          if (fingerprintRef.current === started) {
            setTestState({
              fingerprint: started,
              error: getDatabaseConnectionErrorMessage(
                t,
                error,
                'databaseConnections.form.testFailed',
              ),
            })
          }
        },
      },
    )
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
        setError('name', {
          message: t('databaseConnections.errors.DATABASE_CONNECTION_NAME_TAKEN'),
        })
      } else {
        setError('root.server', {
          message: getDatabaseConnectionErrorMessage(
            t,
            error,
            'databaseConnections.loadError',
          ),
        })
      }
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {errors.root?.server?.message && (
        <FormErrorAlert message={errors.root.server.message} />
      )}

      {/* Name */}
      <div className="space-y-1">
        <Label htmlFor="db-name" required>
          {t('databaseConnections.form.name')}
        </Label>
        <Input
          id="db-name"
          maxLength={150}
          {...register('name')}
          aria-invalid={Boolean(errors.name)}
        />
        {errors.name && (
          <p className="text-xs text-destructive">{errors.name.message}</p>
        )}
      </div>

      {/* Type */}
      <div className="space-y-1">
        <Label htmlFor="db-type">
          {t('databaseConnections.form.type')}
        </Label>
        <Controller
          control={control}
          name="type"
          render={({ field }) => (
            <Select
              value={field.value}
              onValueChange={(val: DatabaseType) => {
                field.onChange(val)
                const currentPort = getValues('port')
                const newPort = nextPortForType(
                  previousTypeRef.current,
                  val,
                  currentPort,
                )
                setValue('port', newPort, {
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

      {/* Host and Port */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="db-host" required>
            {t('databaseConnections.form.host')}
          </Label>
          <Input
            id="db-host"
            className="font-mono text-sm"
            autoComplete="off"
            spellCheck={false}
            {...register('host')}
            aria-invalid={Boolean(errors.host)}
          />
          <p className="text-xs text-muted-foreground">
            {t('databaseConnections.form.hostHint')}
          </p>
          {errors.host && (
            <p className="text-xs text-destructive">{errors.host.message}</p>
          )}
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
          {errors.port && (
            <p className="text-xs text-destructive">{errors.port.message}</p>
          )}
        </div>
      </div>

      {/* Database Name */}
      <div className="space-y-1">
        <Label htmlFor="db-databaseName" required>
          {t('databaseConnections.form.databaseName')}
        </Label>
        <Input
          id="db-databaseName"
          autoComplete="off"
          {...register('databaseName')}
          aria-invalid={Boolean(errors.databaseName)}
        />
        {errors.databaseName && (
          <p className="text-xs text-destructive">
            {errors.databaseName.message}
          </p>
        )}
      </div>

      {/* Username */}
      <div className="space-y-1">
        <Label htmlFor="db-username" required>
          {t('databaseConnections.form.username')}
        </Label>
        <Input
          id="db-username"
          autoComplete="off"
          {...register('username')}
          aria-invalid={Boolean(errors.username)}
        />
        <p className="text-xs text-muted-foreground">
          {t('databaseConnections.form.usernameHint')}
        </p>
        {errors.username && (
          <p className="text-xs text-destructive">{errors.username.message}</p>
        )}
      </div>

      {/* Password */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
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
          {...register('password')}
          aria-describedby={isEdit ? 'db-password-hint' : undefined}
          aria-invalid={Boolean(errors.password)}
        />
        {isEdit && (
          <p id="db-password-hint" className="text-xs text-muted-foreground">
            {t('databaseConnections.form.passwordSavedHint')}
          </p>
        )}
        {errors.password && (
          <p className="text-xs text-destructive">{errors.password.message}</p>
        )}
      </div>

      {/* TLS Switches */}
      <div className="space-y-3 rounded-md border p-3">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label htmlFor="db-tls">{t('databaseConnections.form.tls')}</Label>
            <p className="text-xs text-muted-foreground">
              {t('databaseConnections.form.tlsHint')}
            </p>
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
                  if (checked) {
                    setValue('tlsVerifyCertificate', true, {
                      shouldDirty: true,
                    })
                  }
                }}
              />
            )}
          />
        </div>

        <div className="flex items-center justify-between pt-2 border-t">
          <div className="space-y-0.5">
            <Label
              htmlFor="db-tls-verify"
              className={!tlsEnabled ? 'text-muted-foreground' : ''}
            >
              {t('databaseConnections.form.tlsVerify')}
            </Label>
            <p className="text-xs text-muted-foreground">
              {tlsEnabled
                ? getValues('tlsVerifyCertificate')
                  ? t('databaseConnections.form.tlsVerifyHint')
                  : t('databaseConnections.form.tlsNoVerifyHint')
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
      </div>

      {/* Advanced Settings Accordion */}
      <div className="border rounded-md">
        <button
          type="button"
          onClick={() => setAdvancedOpen((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2 text-sm font-medium hover:bg-muted/50 transition-colors"
          aria-expanded={advancedOpen}
          aria-controls="db-advanced-panel"
        >
          <span>{t('databaseConnections.form.advanced')}</span>
          {advancedOpen ? (
            <ChevronDown className="size-4 text-muted-foreground" />
          ) : (
            <ChevronRight className="size-4 text-muted-foreground" />
          )}
        </button>

        {advancedOpen && (
          <div id="db-advanced-panel" className="border-t p-3 space-y-1">
            <Label htmlFor="db-timeout">
              {t('databaseConnections.form.connectTimeout')}
            </Label>
            <Input
              id="db-timeout"
              type="number"
              min={1}
              max={60}
              {...register('connectTimeoutSeconds', { valueAsNumber: true })}
              aria-invalid={Boolean(errors.connectTimeoutSeconds)}
            />
            <p className="text-xs text-muted-foreground">
              {t('databaseConnections.form.connectTimeoutHint')}
            </p>
            {errors.connectTimeoutSeconds && (
              <p className="text-xs text-destructive">
                {errors.connectTimeoutSeconds.message}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Test inline result display */}
      {visibleTest && (
        <div className="pt-1">
          {visibleTest.result ? (
            visibleTest.result.success ? (
              <div
                role="status"
                className="rounded-md bg-success/10 border border-success/30 p-2.5 text-xs text-success-foreground"
              >
                {t('databaseConnections.form.testSuccess', {
                  duration: visibleTest.result.durationMs,
                })}
              </div>
            ) : (
              <div
                role="alert"
                className="rounded-md bg-destructive/10 border border-destructive/30 p-2.5 text-xs text-destructive"
              >
                {t('databaseConnections.form.testFailedWithDuration', {
                  message: t(databaseTestErrorKey(visibleTest.result.errorCode)),
                  duration: visibleTest.result.durationMs,
                })}
              </div>
            )
          ) : visibleTest.error ? (
            <div
              role="alert"
              className="rounded-md bg-destructive/10 border border-destructive/30 p-2.5 text-xs text-destructive"
            >
              {visibleTest.error}
            </div>
          ) : null}
        </div>
      )}

      {/* Footer Actions */}
      <DialogFooter className="flex-col sm:flex-row gap-2 pt-2">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={isSaving}
        >
          {t('databaseConnections.form.cancel')}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={handleRunTest}
          disabled={testMutation.isPending || isSaving}
        >
          {testMutation.isPending ? (
            <>
              <Loader2 className="mr-1.5 size-3.5 animate-spin" />
              {t('databaseConnections.form.testing')}
            </>
          ) : (
            <>
              <PlugZap className="mr-1.5 size-3.5" />
              {t('databaseConnections.form.test')}
            </>
          )}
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
            {connection
              ? t('databaseConnections.form.editTitle')
              : t('databaseConnections.form.createTitle')}
          </DialogTitle>
          <DialogDescription>
            {t('databaseConnections.form.description')}
          </DialogDescription>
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
