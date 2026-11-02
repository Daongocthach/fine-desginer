import { useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { FormErrorAlert, FormSelect, useFieldError } from '@/common/components/form'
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
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import {
  CONNECTION_NAME_MAX_LENGTH,
  CONNECTION_PROTOCOL_IDS,
  CONNECTION_PROTOCOLS,
  type ConnectionProtocol,
} from '../constants'
import { useCreateDatasource, useUpdateDatasource } from '../hooks/useDatasourceMutations'
import { createConnectionSchema, type ConnectionFormValues } from '../schemas'
import type { ConnectionTestOutcome, CreatedDatasourceResult, Datasource } from '../types'
import {
  toConnectionFormValues,
  toCreateDatasourcePayload,
  toUpdateDatasourcePayload,
} from '../utils/connection.mapper'
import { isConnectionProtocol } from '../utils/connection.utils'
import { MqttAdvancedFields } from './MqttAdvancedFields'

interface ConnectionFormDialogProps {
  open: boolean
  /** Project owning the connection. */
  projectId: string
  /** Protocol preselected for a new connection. */
  protocol?: ConnectionProtocol
  /** Allow choosing the protocol when creating. */
  protocolSelectable?: boolean
  /** Connection being edited; omit to create. */
  datasource?: Datasource | null
  /** Every existing connection of the project, used for duplicate checks. */
  existing: readonly Datasource[]
  onClose: () => void
}

/** Creates or edits a connection of the project. Names and endpoints are unique within the project. */
export function ConnectionFormDialog({ open, onClose, ...props }: ConnectionFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {open && <ConnectionForm key={props.datasource?.id ?? props.protocol ?? 'new'} onClose={onClose} {...props} />}
    </Dialog>
  )
}

/** Reports the result of the test that runs after a connection was created. */
function notifyCreated(t: TFunction, test: ConnectionTestOutcome) {
  switch (test.kind) {
    case 'connected':
      toast.success(t('connections.toast.createdConnected'))
      break
    case 'unsupported':
      toast.success(t('connections.toast.createdUntestable'))
      break
    case 'unreachable':
      toast.warning(t('connections.toast.createdUnreachable'))
      break
    case 'failed':
      toast.warning(t('connections.toast.createdTestFailed', { message: test.message }))
      break
  }
}

function ConnectionForm({
  projectId,
  protocol: initialProtocol = 'OPC_UA',
  protocolSelectable = false,
  datasource,
  existing,
  onClose,
}: Omit<ConnectionFormDialogProps, 'open'>) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const editing = Boolean(datasource)
  const createDatasource = useCreateDatasource(projectId)
  const updateDatasource = useUpdateDatasource(projectId)
  const others = useMemo(() => existing.filter((item) => item.id !== datasource?.id), [datasource?.id, existing])
  const schema = useMemo(() => createConnectionSchema(others), [others])
  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ConnectionFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toConnectionFormValues(datasource, initialProtocol),
    // Duplicate names and endpoints are reported while typing.
    mode: 'onChange',
  })
  const protocol = useWatch({ control, name: 'protocol' })
  const protocolInfo = CONNECTION_PROTOCOLS[protocol] ?? CONNECTION_PROTOCOLS.OPC_UA
  const pending = isSubmitting || createDatasource.isPending || updateDatasource.isPending

  const chooseProtocol = (next: string) => {
    if (!isConnectionProtocol(next)) return
    setValue('name', CONNECTION_PROTOCOLS[next].name, { shouldValidate: true })
    setValue('endpoint', CONNECTION_PROTOCOLS[next].endpoint, { shouldValidate: true })
  }

  const onSubmit = handleSubmit(async (values) => {
    if (datasource) {
      try {
        await updateDatasource.mutateAsync({ id: datasource.id, payload: toUpdateDatasourcePayload(values) })
      } catch (error) {
        setError('root.server', { message: getErrorMessage(error, t('connections.toast.saveFailed')) })
        return
      }
      toast.success(t('connections.toast.updated'))
      onClose()
      return
    }

    let result: CreatedDatasourceResult
    try {
      result = await createDatasource.mutateAsync(toCreateDatasourcePayload(values))
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('connections.toast.saveFailed')) })
      return
    }
    // The connection exists now: close even when the follow-up test failed.
    onClose()
    notifyCreated(t, result.test)
  })

  return (
    <DialogContent className="max-h-[92dvh] w-[500px] max-w-[calc(100vw-1.5rem)] overflow-y-auto p-5 sm:p-6">
      <form onSubmit={(event) => void onSubmit(event)} noValidate>
        <DialogHeader>
          <DialogTitle>
            {editing
              ? t('connections.form.editTitle', { protocol: protocolInfo.label })
              : t('connections.form.createTitle', { protocol: protocolInfo.label })}
          </DialogTitle>
          <DialogDescription className="sr-only">{t('connections.form.description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-5">
          {/* The title already names a fixed protocol; the picker only shows when it can change. */}
          {protocolSelectable && !editing && (
            <FormSelect
              control={control}
              name="protocol"
              id="connection-protocol"
              label={t('connections.form.protocol')}
              options={CONNECTION_PROTOCOL_IDS.map((id) => ({ value: id, label: CONNECTION_PROTOCOLS[id].label }))}
              onValueChange={chooseProtocol}
            />
          )}
          <Input
            id="connection-name"
            label={t('connections.form.name')}
            placeholder={protocolInfo.name}
            required
            maxLength={CONNECTION_NAME_MAX_LENGTH}
            error={fieldError(errors.name)}
            {...register('name')}
          />
          <Input
            id="connection-endpoint"
            label={t('connections.form.endpoint')}
            placeholder={protocolInfo.endpoint}
            required
            className="font-mono"
            error={fieldError(errors.endpoint)}
            hint={
              errors.endpoint
                ? undefined
                : protocol === 'OPC_UA'
                  ? t('connections.form.opcUaHint')
                  : protocol === 'MQTT'
                    ? t('mqtt.connection.endpointHint')
                    : t('connections.form.endpointHint')
            }
            {...register('endpoint')}
          />
          {protocol === 'MQTT' && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  id="connection-username"
                  label={t('mqtt.connection.username')}
                  autoComplete="off"
                  error={fieldError(errors.username)}
                  {...register('username')}
                />
                <Input
                  id="connection-password"
                  type="password"
                  label={t('mqtt.connection.password')}
                  autoComplete="new-password"
                  placeholder={editing ? t('mqtt.connection.passwordKeep') : undefined}
                  error={fieldError(errors.password)}
                  {...register('password')}
                />
              </div>
              <FormSelect
                control={control}
                name="qos"
                id="connection-qos"
                label={t('mqtt.connection.qos')}
                hint={t('mqtt.connection.qosHint')}
                options={[
                  { value: '0', label: t('mqtt.connection.qos0') },
                  { value: '1', label: t('mqtt.connection.qos1') },
                ]}
              />
              <MqttAdvancedFields
                control={control}
                register={register}
                errors={errors}
                defaultOpen={Boolean(
                  datasource &&
                  (datasource.config?.clientId || datasource.config?.will || datasource.config?.cleanSession === false),
                )}
              />
            </>
          )}
          <FormErrorAlert message={errors.root?.server?.message} />
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={pending || Boolean(errors.name) || Boolean(errors.endpoint)}>
            {pending ? t('common.saving') : editing ? t('common.saveChanges') : t('connections.form.submitCreate')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
