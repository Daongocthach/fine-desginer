import { useMemo, useState } from 'react'
import { useForm, useWatch, type FieldErrors } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, ChevronDown, ChevronRight, ListPlus } from 'lucide-react'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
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
import { CONNECTION_NAME_MAX_LENGTH } from '../../constants/connection-protocols.constants'
import {
  MODBUS_POLL_INTERVAL_MS,
  MODBUS_RTU_UNIT_ID,
  MODBUS_TIMEOUT_MS,
  MODBUS_UNIT_ID,
  type ModbusTransport,
} from '../../constants/modbus.constants'
import { useCreateModbusDatasource, useUpdateModbusDatasource } from '../../hooks/useModbus'
import { createModbusConnectionSchema, type ModbusConnectionFormValues } from '../../schemas/modbus.schema'
import type { Datasource } from '../../types'
import { modbusApiErrorMessage } from '../../utils/modbus-messages.utils'
import { toCreateModbusPayload, toModbusConnectionFormValues, toUpdateModbusPayload } from '../../utils/modbus.mapper'
import { modbusConfigOf, modbusEndpointLabel } from '../../utils/modbus.utils'
import { ModbusTestSection } from './ModbusTestSection'
import { ModbusAddressFields, ModbusSerialLineFields } from './ModbusTransportFields'

interface ModbusConnectionDialogProps {
  open: boolean
  projectId: string
  /** Connection being edited; omit to create. */
  datasource?: Datasource | null
  /** Every connection of the project, for duplicate checks. */
  existing: readonly Datasource[]
  onClose: () => void
  /** "Set up variables" after creating. */
  onManageTags?: (datasource: Datasource) => void
}

/**
 * Creates or edits a Modbus connection: Modbus TCP, or Modbus RTU/ASCII on a
 * serial port or through a TCP gateway. After creating, the dialog stays
 * open on a separate step: the connection is saved (and listed) whether or not
 * the PLC answers, and testing is an explicit action.
 */
export function ModbusConnectionDialog({ open, onClose, ...props }: ModbusConnectionDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {open && <ModbusConnectionFlow key={props.datasource?.id ?? 'new'} onClose={onClose} {...props} />}
    </Dialog>
  )
}

const ADVANCED_FIELDS = ['unitId', 'timeoutMs', 'pollIntervalMs', 'dataBits', 'stopBits'] as const
const FIELD_ORDER = ['name', 'transport', 'host', 'port', 'path', 'baudRate', 'parity', ...ADVANCED_FIELDS] as const

function ModbusConnectionFlow({
  projectId,
  datasource,
  existing,
  onClose,
  onManageTags,
}: Omit<ModbusConnectionDialogProps, 'open'>) {
  const [created, setCreated] = useState<Datasource | null>(null)
  if (created)
    return (
      <CreatedStep
        projectId={projectId}
        datasource={created}
        onClose={onClose}
        onManageTags={onManageTags ? () => onManageTags(created) : undefined}
      />
    )
  return (
    <ConnectionForm
      projectId={projectId}
      datasource={datasource}
      existing={existing}
      onClose={onClose}
      onCreated={setCreated}
    />
  )
}

function ConnectionForm({
  projectId,
  datasource,
  existing,
  onClose,
  onCreated,
}: Omit<ModbusConnectionDialogProps, 'open' | 'onManageTags'> & { onCreated: (datasource: Datasource) => void }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const editing = Boolean(datasource)
  const createDatasource = useCreateModbusDatasource(projectId)
  const updateDatasource = useUpdateModbusDatasource(projectId)
  const others = useMemo(() => existing.filter((item) => item.id !== datasource?.id), [datasource?.id, existing])
  const schema = useMemo(() => createModbusConnectionSchema(others), [others])
  const defaultValues = useMemo(() => toModbusConnectionFormValues(datasource), [datasource])
  const [advancedOpen, setAdvancedOpen] = useState(
    () =>
      editing &&
      (defaultValues.unitId !== MODBUS_UNIT_ID.default ||
        defaultValues.dataBits !== (defaultValues.transport === 'ASCII' ? 7 : 8) ||
        defaultValues.stopBits !== 1 ||
        defaultValues.timeoutMs !== MODBUS_TIMEOUT_MS.default ||
        defaultValues.pollIntervalMs !== MODBUS_POLL_INTERVAL_MS.default),
  )
  const {
    control,
    register,
    handleSubmit,
    setError,
    setFocus,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ModbusConnectionFormValues>({
    resolver: zodResolver(schema),
    defaultValues,
    shouldFocusError: false,
  })
  const pending = isSubmitting || createDatasource.isPending || updateDatasource.isPending
  const transport = useWatch({ control, name: 'transport' })
  const unitRange = transport === 'TCP' ? MODBUS_UNIT_ID : MODBUS_RTU_UNIT_ID

  /** Serial devices start at unit 1 and ASCII lines usually use 7 data bits. */
  const changeTransport = (next: ModbusTransport) => {
    if (next !== 'TCP' && getValues('unitId') < MODBUS_RTU_UNIT_ID.min) setValue('unitId', MODBUS_RTU_UNIT_ID.default)
    setValue('dataBits', next === 'ASCII' ? 7 : 8)
  }

  /** Focuses the first invalid field, opening the advanced section if needed. */
  const focusFirstError = (fieldErrors: FieldErrors<ModbusConnectionFormValues>) => {
    const first = FIELD_ORDER.find((field) => fieldErrors[field])
    if (!first) return
    if ((ADVANCED_FIELDS as readonly string[]).includes(first) && !advancedOpen) {
      setAdvancedOpen(true)
      requestAnimationFrame(() => setFocus(first))
      return
    }
    setFocus(first)
  }

  const onSubmit = handleSubmit(async (values) => {
    if (pending) return
    try {
      if (datasource) {
        await updateDatasource.mutateAsync({ id: datasource.id, payload: toUpdateModbusPayload(values) })
        toast.success(t('connections.toast.updated'))
        onClose()
        return
      }
      onCreated(await createDatasource.mutateAsync(toCreateModbusPayload(values)))
    } catch (error) {
      // Values stay in the form; the error is shown next to it.
      setError('root.server', { message: modbusApiErrorMessage(t, error, t('connections.toast.saveFailed')) })
    }
  }, focusFirstError)

  const numberField = { valueAsNumber: true } as const
  const legacyEndpoint =
    datasource && typeof datasource.config?.endpoint === 'string' && typeof datasource.config?.host !== 'string'
      ? datasource.config.endpoint
      : null

  return (
    <DialogContent className="max-h-[92dvh] w-[500px] max-w-[calc(100vw-1.5rem)] overflow-y-auto p-5 sm:p-6">
      <form onSubmit={(event) => void onSubmit(event)} noValidate>
        <DialogHeader>
          <DialogTitle>{editing ? t('modbus.form.editTitle') : t('modbus.form.createTitle')}</DialogTitle>
          <DialogDescription>{t('modbus.form.description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-5">
          {legacyEndpoint && (
            <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
              {t('modbus.form.legacyEndpoint', { endpoint: legacyEndpoint })}
            </p>
          )}
          <Input
            id="modbus-connection-name"
            label={t('modbus.form.fields.name')}
            placeholder={t('modbus.form.namePlaceholder')}
            required
            autoFocus
            maxLength={CONNECTION_NAME_MAX_LENGTH}
            error={fieldError(errors.name)}
            {...register('name')}
          />
          <ModbusAddressFields
            control={control}
            register={register}
            errors={errors}
            transport={transport}
            onTransportChange={changeTransport}
          />

          <div className="rounded-lg border border-border">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setAdvancedOpen((current) => !current)}
              aria-expanded={advancedOpen}
              aria-controls="modbus-connection-advanced"
              className="w-full justify-start gap-1.5 px-3 text-sm font-medium"
            >
              {advancedOpen ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
              {t('modbus.form.advanced')}
            </Button>
            {advancedOpen && (
              <div id="modbus-connection-advanced" className="space-y-4 border-t border-border p-3">
                <Input
                  id="modbus-connection-unit"
                  label={t('modbus.form.fields.unitId')}
                  type="number"
                  inputMode="numeric"
                  min={unitRange.min}
                  max={unitRange.max}
                  className="font-mono"
                  hint={errors.unitId ? undefined : t('modbus.form.unitIdHint', unitRange)}
                  error={fieldError(errors.unitId)}
                  {...register('unitId', numberField)}
                />
                <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
                  <Input
                    id="modbus-connection-timeout"
                    label={t('modbus.form.fields.timeoutMs')}
                    type="number"
                    inputMode="numeric"
                    min={MODBUS_TIMEOUT_MS.min}
                    max={MODBUS_TIMEOUT_MS.max}
                    step={100}
                    className="font-mono"
                    hint={errors.timeoutMs ? undefined : t('modbus.form.rangeMsHint', MODBUS_TIMEOUT_MS)}
                    error={fieldError(errors.timeoutMs)}
                    {...register('timeoutMs', numberField)}
                  />
                  <Input
                    id="modbus-connection-poll"
                    label={t('modbus.form.fields.pollIntervalMs')}
                    type="number"
                    inputMode="numeric"
                    min={MODBUS_POLL_INTERVAL_MS.min}
                    max={MODBUS_POLL_INTERVAL_MS.max}
                    step={500}
                    className="font-mono"
                    hint={errors.pollIntervalMs ? undefined : t('modbus.form.rangeMsHint', MODBUS_POLL_INTERVAL_MS)}
                    error={fieldError(errors.pollIntervalMs)}
                    {...register('pollIntervalMs', numberField)}
                  />
                </div>
                <ModbusSerialLineFields control={control} transport={transport} />
              </div>
            )}
          </div>
          <FormErrorAlert message={errors.root?.server?.message} />
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pending
              ? editing
                ? t('common.saving')
                : t('modbus.form.creating')
              : editing
                ? t('common.saveChanges')
                : t('modbus.form.submitCreate')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

function CreatedStep({
  projectId,
  datasource,
  onClose,
  onManageTags,
}: {
  projectId: string
  datasource: Datasource
  onClose: () => void
  onManageTags?: () => void
}) {
  const { t } = useTranslation()
  const config = modbusConfigOf(datasource)
  return (
    <DialogContent className="max-h-[92dvh] w-[500px] max-w-[calc(100vw-1.5rem)] overflow-y-auto p-5 sm:p-6">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <CheckCircle2 aria-hidden="true" className="size-5 text-success" />
          {t('modbus.created.title')}
        </DialogTitle>
        <DialogDescription>{t('modbus.created.description')}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 py-4">
        <div className="rounded-lg border border-border bg-muted/30 px-3 py-2.5">
          <p className="text-sm font-semibold text-foreground break-words">{datasource.name}</p>
          <p className="mt-0.5 font-mono text-xs text-muted-foreground">
            {modbusEndpointLabel(datasource)} · {t('modbus.form.unitShort', { unitId: config.unitId })}
          </p>
        </div>
        <ModbusTestSection projectId={projectId} datasource={datasource} tags={[]} />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          {t('common.close')}
        </Button>
        {onManageTags && (
          <Button type="button" onClick={onManageTags}>
            <ListPlus aria-hidden="true" />
            {t('modbus.created.setupTags')}
          </Button>
        )}
      </DialogFooter>
    </DialogContent>
  )
}
