import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { MoreHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { toast } from '@/common/components/ui/sonner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { modbusWriteSchema, type ModbusWriteFormValues } from '../../schemas/modbus-write.schema'
import { useModbusWrite } from '../../hooks/useModbus'
import type { ModbusWriteRequest } from '../../types'
import { modbusApiErrorMessage } from '../../utils/modbus-messages.utils'

interface Props {
  projectId: string
  datasourceId: string
  target: Omit<ModbusWriteRequest, 'value'>
  currentValue: number | boolean | string | null | undefined
  onWritten: () => Promise<void>
}

export function ModbusDirectWrite({ projectId, datasourceId, target, currentValue, onWritten }: Props) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const [open, setOpen] = useState(false)
  const write = useModbusWrite(projectId, datasourceId)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ModbusWriteFormValues>({
    resolver: zodResolver(modbusWriteSchema),
    defaultValues: { value: '' },
  })
  const address = `${target.area}:${target.offset}`
  const submit = handleSubmit(async ({ value }) => {
    try {
      await write.mutateAsync({ ...target, value })
    } catch {
      return
    }
    toast.success(t('modbus.directWrite.success', { address }))
    setOpen(false)
    await onWritten()
  })
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (isSubmitting) return
        setOpen(next)
        if (next) {
          write.reset()
          reset({
            value:
              currentValue == null
                ? ''
                : typeof currentValue === 'boolean'
                  ? currentValue
                    ? '1'
                    : '0'
                  : String(currentValue),
          })
        }
      }}
    >
      <SimpleTooltip content={t('modbus.directWrite.title')}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="text-muted-foreground/50 hover:text-foreground"
            aria-label={t('modbus.directWrite.actions', { address })}
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </PopoverTrigger>
      </SimpleTooltip>
      <PopoverContent align="end" onClick={(event) => event.stopPropagation()}>
        <form onSubmit={(event) => void submit(event)} className="space-y-3" noValidate>
          <p className="font-semibold">{t('modbus.directWrite.title')}</p>
          <p className="text-muted-foreground">
            {t('modbus.directWrite.hint', { address, dataType: target.dataType })}
          </p>
          <Input
            label={t('modbus.directWrite.value')}
            required
            disabled={isSubmitting}
            hint={target.area === 'CO' ? t('modbus.directWrite.coilHint') : undefined}
            error={fieldError(errors.value)}
            {...register('value')}
          />
          <FormErrorAlert
            message={write.error ? modbusApiErrorMessage(t, write.error, t('modbus.directWrite.failed')) : undefined}
          />
          <Button type="submit" size="sm" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? t('modbus.directWrite.pending') : t('modbus.directWrite.submit')}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  )
}
