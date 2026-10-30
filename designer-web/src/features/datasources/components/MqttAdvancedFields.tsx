import { useState } from 'react'
import { Controller, type Control, type FieldErrors, type UseFormRegister } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { MQTT_CLIENT_ID_MAX_LENGTH, MQTT_MAX_WILL_PAYLOAD_LENGTH } from '../constants/mqtt.constants'
import type { ConnectionFormValues } from '../schemas'

interface MqttAdvancedFieldsProps {
  control: Control<ConnectionFormValues>
  register: UseFormRegister<ConnectionFormValues>
  errors: FieldErrors<ConnectionFormValues>
  /** Open at first, e.g. when editing a connection that uses these settings. */
  defaultOpen: boolean
}

function CheckField({
  control,
  name,
  id,
  label,
  hint,
}: {
  control: Control<ConnectionFormValues>
  name: 'persistentSession' | 'willRetain'
  id: string
  label: string
  hint: string
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <div className="flex items-start gap-2.5">
          <Checkbox
            id={id}
            ref={field.ref}
            checked={field.value}
            onCheckedChange={(checked) => field.onChange(checked === true)}
            onBlur={field.onBlur}
            aria-describedby={`${id}-hint`}
            className="mt-0.5"
          />
          <div className="space-y-0.5">
            <Label htmlFor={id} className="text-sm font-medium">
              {label}
            </Label>
            <p id={`${id}-hint`} className="text-xs text-muted-foreground">
              {hint}
            </p>
          </div>
        </div>
      )}
    />
  )
}

/** Client ID, persistent session and Last Will of an MQTT connection (collapsed by default). */
export function MqttAdvancedFields({ control, register, errors, defaultOpen }: MqttAdvancedFieldsProps) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const [open, setOpen] = useState(defaultOpen || Boolean(errors.clientId || errors.willTopic))
  const expanded = open || Boolean(errors.clientId || errors.willTopic || errors.willPayload)
  return (
    <div className="rounded-lg border border-border">
      <Button
        type="button"
        variant="ghost"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={expanded}
        aria-controls="mqtt-connection-advanced"
        className="w-full justify-start gap-1.5 px-3 text-sm font-medium"
      >
        {expanded ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
        {t('mqtt.connection.advanced')}
      </Button>
      {expanded && (
        <div id="mqtt-connection-advanced" className="space-y-4 border-t border-border p-3">
          <Input
            id="connection-client-id"
            label={t('mqtt.connection.clientId')}
            hint={errors.clientId ? undefined : t('mqtt.connection.clientIdHint')}
            autoComplete="off"
            spellCheck={false}
            maxLength={MQTT_CLIENT_ID_MAX_LENGTH}
            className="font-mono"
            error={fieldError(errors.clientId)}
            {...register('clientId')}
          />
          <CheckField
            control={control}
            name="persistentSession"
            id="connection-persistent-session"
            label={t('mqtt.connection.persistentSession')}
            hint={t('mqtt.connection.persistentSessionHint')}
          />
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
            <Input
              id="connection-will-topic"
              label={t('mqtt.connection.willTopic')}
              placeholder="fine/status"
              hint={errors.willTopic ? undefined : t('mqtt.connection.willTopicHint')}
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
              error={fieldError(errors.willTopic)}
              {...register('willTopic')}
            />
            <Input
              id="connection-will-payload"
              label={t('mqtt.connection.willPayload')}
              maxLength={MQTT_MAX_WILL_PAYLOAD_LENGTH}
              className="font-mono"
              error={fieldError(errors.willPayload)}
              {...register('willPayload')}
            />
          </div>
          <CheckField
            control={control}
            name="willRetain"
            id="connection-will-retain"
            label={t('mqtt.connection.willRetain')}
            hint={t('mqtt.connection.willRetainHint')}
          />
        </div>
      )}
    </div>
  )
}
