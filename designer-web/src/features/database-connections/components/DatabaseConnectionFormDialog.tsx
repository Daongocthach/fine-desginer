import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useForm, useWatch, type FieldErrors } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { Spinner } from '@/common/components/ui/spinner'
import { FormErrorAlert } from '@/common/components/form/FormErrorAlert'
import { confirmDialog } from '@/common/components/feedback'
import { extractErrorCode } from '@/services/api'
import { useCreateDatabaseConnection, useDatabaseConnectionFormDatabases, useUpdateDatabaseConnection } from '../hooks'
import {
  createDatabaseConnectionSchema,
  DATABASE_LIST_FIELD_NAMES,
  DatabaseConnectionFormValues,
  GENERAL_STEP_FIELDS,
} from '../schemas'
import { DatabaseConnection, DatabaseType } from '../types'
import { getDatabaseConnectionErrorMessage } from '../utils/database-connection-errors'
import {
  toCreatePayload,
  toDatabaseListPayload,
  toFormValues,
  toUpdatePayload,
} from '../utils/database-connection.mapper'
import { serverFingerprint } from '../utils/database-connection.utils'
import { DatabaseConnectionAdvancedSettings } from './DatabaseConnectionAdvancedSettings'
import { databaseListStatus, type DatabaseListState, type FormStep } from './DatabaseConnectionFormDialog.utils'
import { DatabaseConnectionGeneralStep } from './DatabaseConnectionGeneralStep'
import { DatabaseConnectionServerFields } from './DatabaseConnectionServerFields'
import { StepIndicator } from './DatabaseConnectionStepIndicator'

interface DatabaseConnectionFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  connection: DatabaseConnection | null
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

  const form = useForm<DatabaseConnectionFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(connection),
    mode: 'onTouched',
  })
  const {
    handleSubmit,
    control,
    setValue,
    getValues,
    trigger,
    setError,
    getFieldState,
    formState: { errors, isDirty, isSubmitting },
  } = form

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

  // `reset` of a mutation is stable, so this only runs on unmount.
  const { reset: resetListMutation } = listMutation
  const { reset: resetCreateMutation } = createMutation
  const { reset: resetUpdateMutation } = updateMutation
  useEffect(() => {
    return () => {
      resetListMutation()
      resetCreateMutation()
      resetUpdateMutation()
    }
  }, [resetListMutation, resetCreateMutation, resetUpdateMutation])

  // Subscribes to the server fields so the fingerprint is recomputed when one changes.
  useWatch({ control, name: DATABASE_LIST_FIELD_NAMES })
  const fingerprint = serverFingerprint(getValues())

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

  const databaseStatus = databaseListStatus(t, {
    isPending: listMutation.isPending,
    visibleList,
    isStaleList,
  })

  return (
    <form onSubmit={handleFormSubmit} className="space-y-4" noValidate>
      <StepIndicator step={step} />

      {errors.root?.server?.message && <FormErrorAlert message={errors.root.server.message} />}

      {step === 1 && <DatabaseConnectionGeneralStep form={form} previousTypeRef={previousTypeRef} />}

      {step === 2 && (
        <div className="space-y-4">
          <DatabaseConnectionServerFields
            form={form}
            isEdit={isEdit}
            connection={connection}
            manualDatabase={manualDatabase}
            onToggleManualDatabase={() => setManualDatabase((value) => !value)}
            databaseOptions={databaseOptions}
            databaseStatus={databaseStatus}
            isLoadingDatabases={listMutation.isPending}
            isSaving={isSaving}
            onPasswordBlur={() => {
              if (!visibleList) void loadDatabases({ silent: true })
            }}
            onLoadDatabases={() => void loadDatabases({ silent: false })}
          />

          <DatabaseConnectionAdvancedSettings
            form={form}
            open={advancedOpen}
            onOpenChange={setAdvancedOpen}
            tlsEnabled={tlsEnabled}
            tlsVerifyCertificate={tlsVerifyCertificate}
          />
        </div>
      )}

      <DialogFooter>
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
                  <Spinner className="mr-1.5 size-3.5" />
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
      <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>
            {connection ? t('databaseConnections.form.editTitle') : t('databaseConnections.form.createTitle')}
          </DialogTitle>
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
