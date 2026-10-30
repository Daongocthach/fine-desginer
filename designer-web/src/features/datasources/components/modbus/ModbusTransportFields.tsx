import { Controller, type Control, type FieldErrors, type UseFormRegister } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { FormSelect, useFieldError } from '@/common/components/form'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import {
  MODBUS_BAUD_RATES,
  MODBUS_DATA_BITS,
  MODBUS_PARITIES,
  MODBUS_PORT,
  MODBUS_STOP_BITS,
  MODBUS_TRANSPORTS,
  type ModbusTransport,
} from '../../constants/modbus.constants'
import type { ModbusConnectionFormValues } from '../../schemas/modbus.schema'
import { isSerialTransport } from '../../utils/modbus.utils'

type NumberField = 'baudRate' | 'dataBits' | 'stopBits'

interface FieldsProps {
  control: Control<ModbusConnectionFormValues>
  register: UseFormRegister<ModbusConnectionFormValues>
  errors: FieldErrors<ModbusConnectionFormValues>
  transport: ModbusTransport
}

/** Select of a numeric field (baud rate, data bits, stop bits). */
function NumberSelect({
  control,
  name,
  id,
  label,
  values,
}: {
  control: Control<ModbusConnectionFormValues>
  name: NumberField
  id: string
  label: string
  values: readonly number[]
}) {
  const fieldError = useFieldError()
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Select value={String(field.value)} onValueChange={(next) => field.onChange(Number(next))}>
          <SelectTrigger
            ref={field.ref}
            id={id}
            label={label}
            onBlur={field.onBlur}
            error={fieldError(fieldState.error)}
            className="font-mono"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {values.map((value) => (
              <SelectItem key={value} value={String(value)}>
                {value}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    />
  )
}

/**
 * How the server reaches the device, and its address: IP and port (TCP, RTU
 * over a TCP gateway), or the serial port with baud rate and parity.
 */
export function ModbusAddressFields({
  control,
  register,
  errors,
  transport,
  onTransportChange,
}: FieldsProps & { onTransportChange: (transport: ModbusTransport) => void }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const serial = isSerialTransport(transport)
  return (
    <>
      <FormSelect
        control={control}
        name="transport"
        id="modbus-connection-transport"
        label={t('modbus.form.fields.transport')}
        hint={t(`modbus.form.transportHints.${transport}`)}
        options={MODBUS_TRANSPORTS.map((value) => ({ value, label: t(`modbus.form.transports.${value}`) }))}
        onValueChange={(value) => onTransportChange(value as ModbusTransport)}
      />
      {serial ? (
        <>
          <Input
            id="modbus-connection-path"
            label={t('modbus.form.fields.path')}
            placeholder="/dev/ttyUSB0"
            required
            autoComplete="off"
            spellCheck={false}
            className="font-mono"
            hint={errors.path ? undefined : t('modbus.form.pathHint')}
            error={fieldError(errors.path)}
            {...register('path')}
          />
          <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
            <NumberSelect
              control={control}
              name="baudRate"
              id="modbus-connection-baud"
              label={t('modbus.form.fields.baudRate')}
              values={MODBUS_BAUD_RATES}
            />
            <FormSelect
              control={control}
              name="parity"
              id="modbus-connection-parity"
              label={t('modbus.form.fields.parity')}
              options={MODBUS_PARITIES.map((value) => ({ value, label: t(`modbus.form.parities.${value}`) }))}
            />
          </div>
        </>
      ) : (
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
            {...register('port', { valueAsNumber: true })}
          />
        </div>
      )}
    </>
  )
}

/** Data bits and stop bits of a serial line (advanced settings). */
export function ModbusSerialLineFields({ control, transport }: Pick<FieldsProps, 'control' | 'transport'>) {
  const { t } = useTranslation()
  if (!isSerialTransport(transport)) return null
  return (
    <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
      <NumberSelect
        control={control}
        name="dataBits"
        id="modbus-connection-data-bits"
        label={t('modbus.form.fields.dataBits')}
        values={MODBUS_DATA_BITS}
      />
      <NumberSelect
        control={control}
        name="stopBits"
        id="modbus-connection-stop-bits"
        label={t('modbus.form.fields.stopBits')}
        values={MODBUS_STOP_BITS}
      />
    </div>
  )
}
