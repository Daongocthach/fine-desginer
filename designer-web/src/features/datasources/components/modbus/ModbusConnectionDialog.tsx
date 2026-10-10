import { useMemo, useState } from 'react'
import { useForm, type FieldErrors } from 'react-hook-form'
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
  MODBUS_PORT,
  MODBUS_TIMEOUT_MS,
  MODBUS_UNIT_ID,
} from '../../constants/modbus.constants'
import { useCreateModbusDatasource, useUpdateModbusDatasource } from '../../hooks/useModbus'
import { createModbusConnectionSchema, type ModbusConnectionFormValues } from '../../schemas/modbus.schema'
import type { Datasource } from '../../types'
import { modbusApiErrorMessage } from '../../utils/modbus-messages.utils'
import { toCreateModbusPayload, toModbusConnectionFormValues, toUpdateModbusPayload } from '../../utils/modbus.mapper'
import { modbusConfigOf, modbusEndpointLabel } from '../../utils/modbus.utils'
import { ModbusTestSection } from './ModbusTestSection'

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
 * Creates or edits a Modbus TCP connection. After creating, the dialog stays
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

const ADVANCED_FIELDS = ['unitId', 'timeoutMs', 'pollIntervalMs'] as const
const FIELD_ORDER = ['name', 'host', 'port', ...ADVANCED_FIELDS] as const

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
        defaultValues.timeoutMs !== MODBUS_TIMEOUT_MS.default ||
        defaultValues.pollIntervalMs !== MODBUS_POLL_INTERVAL_MS.default),
  )
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<ModbusConnectionFormValues>({
    resolver: zodResolver(schema),
    defaultValues,
    shouldFocusError: false,
  })
  const pending = isSubmitting || createDatasource.isPending || updateDatasource.isPending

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
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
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
          <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-[minmax(0,1fr)_7.5rem]">
            <Input
              id="modbus-connection-host"
              label={t('modbus.form.fields.host')}
              placeholder="192.168.1.10"
              required
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
              hint={errors.host ? undefined : t('modbus.form.hostHint')}
              error={fieldError(errors.host)}
              {...register('host')}
            />
            <Input
              id="modbus-connection-port"
              label={t('modbus.form.fields.port')}
              type="number"
              inputMode="numeric"
              required
              min={MODBUS_PORT.min}
              max={MODBUS_PORT.max}
              className="font-mono"
              hint={errors.port ? undefined : t('modbus.form.portHint', MODBUS_PORT)}
              error={fieldError(errors.port)}
              {...register('port', numberField)}
            />
          </div>

          <div className="rounded-xl border border-border">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setAdvancedOpen((current) => !current)}
              aria-expanded={advancedOpen}
              aria-controls="modbus-connection-advanced"
              className="w-full justify-start gap-1.5 rounded-xl px-3 text-sm font-medium"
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
                  min={MODBUS_UNIT_ID.min}
                  max={MODBUS_UNIT_ID.max}
                  className="font-mono"
                  hint={errors.unitId ? undefined : t('modbus.form.unitIdHint', MODBUS_UNIT_ID)}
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
          <CheckCircle2 aria-hidden="true" className="size-5 text-emerald-600 dark:text-emerald-400" />
          {t('modbus.created.title')}
        </DialogTitle>
        <DialogDescription>{t('modbus.created.description')}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 py-4">
        <div className="rounded-xl border border-border bg-muted/30 px-3 py-2.5">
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
