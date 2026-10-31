import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, FormSelect, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { Switch } from '@/common/components/ui/switch'
import { toast } from '@/common/components/ui/sonner'
import { useCreateTag, useUpdateTag } from '@/features/tags/hooks/useTags'
import type { Tag } from '@/features/tags/types'
import { getErrorMessage } from '@/services/api'
import { MQTT_DATA_TYPES, MQTT_TAG_NAME_MAX_LENGTH, MQTT_TAG_UNIT_MAX_LENGTH } from '../../constants/mqtt.constants'
import { mqttTagSchema, type MqttTagFormValues } from '../../schemas/mqtt.schema'
import {
  emptyMqttTagValues,
  toCreateMqttTagPayload,
  toMqttTagFormValues,
  toUpdateMqttTagPayload,
} from '../../utils/mqtt.mapper'

interface MqttTagFormProps {
  projectId: string
  datasourceId: string
  /** Tag being edited; omit to add one. */
  tag?: Tag | null
  onDone: () => void
}

/** Adds or edits one MQTT tag: the topic it reads and how its payload becomes a value. */
export function MqttTagForm({ projectId, datasourceId, tag, onDone }: MqttTagFormProps) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const createTag = useCreateTag()
  const updateTag = useUpdateTag()
  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<MqttTagFormValues>({
    resolver: zodResolver(mqttTagSchema),
    defaultValues: tag ? toMqttTagFormValues(tag) : emptyMqttTagValues(),
  })
  const access = useWatch({ control, name: 'access' })
  const retain = useWatch({ control, name: 'retain' })
  const writable = access !== 'READ'

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (tag) await updateTag.mutateAsync({ id: tag.id, projectId, payload: toUpdateMqttTagPayload(values, tag) })
      else await createTag.mutateAsync(toCreateMqttTagPayload(values, projectId, datasourceId))
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('mqtt.tag.saveFailed')) })
      return
    }
    toast.success(tag ? t('mqtt.tag.updated') : t('mqtt.tag.created'))
    onDone()
  })

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="space-y-4 rounded-xl border border-border bg-muted/40 p-4"
      aria-label={tag ? t('mqtt.tag.editTitle') : t('mqtt.tag.addTitle')}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          id="mqtt-tag-name"
          label={t('mqtt.tag.name')}
          required
          maxLength={MQTT_TAG_NAME_MAX_LENGTH}
          error={fieldError(errors.name)}
          {...register('name')}
        />
        <Input
          id="mqtt-tag-topic"
          label={t('mqtt.tag.topic')}
          placeholder="plant/line1/temperature"
          required
          className="font-mono"
          error={fieldError(errors.topic)}
          {...register('topic')}
        />
        <FormSelect
          control={control}
          name="dataType"
          id="mqtt-tag-type"
          label={t('mqtt.tag.dataType')}
          options={MQTT_DATA_TYPES.map((type) => ({ value: type, label: t(`mqtt.dataTypes.${type}`) }))}
        />
        <Input
          id="mqtt-tag-json-path"
          label={t('mqtt.tag.jsonPath')}
          placeholder="data.temperature"
          className="font-mono"
          hint={errors.jsonPath ? undefined : t('mqtt.tag.jsonPathHint')}
          error={fieldError(errors.jsonPath)}
          {...register('jsonPath')}
        />
        <FormSelect
          control={control}
          name="access"
          id="mqtt-tag-access"
          label={t('mqtt.tag.access')}
          options={[
            { value: 'READ', label: t('mqtt.tag.accessRead') },
            { value: 'READ_WRITE', label: t('mqtt.tag.accessReadWrite') },
          ]}
        />
        <Input
          id="mqtt-tag-unit"
          label={t('mqtt.tag.unit')}
          maxLength={MQTT_TAG_UNIT_MAX_LENGTH}
          error={fieldError(errors.unit)}
          {...register('unit')}
        />
        {writable && (
          <>
            <Input
              id="mqtt-tag-write-topic"
              label={t('mqtt.tag.writeTopic')}
              placeholder="plant/line1/setpoint/set"
              className="font-mono"
              hint={errors.writeTopic ? undefined : t('mqtt.tag.writeTopicHint')}
              error={fieldError(errors.writeTopic)}
              {...register('writeTopic')}
            />
            <div className="flex items-center gap-3 self-end pb-2">
              <Switch
                id="mqtt-tag-retain"
                checked={retain}
                onCheckedChange={(checked) => setValue('retain', checked, { shouldDirty: true })}
              />
              <Label htmlFor="mqtt-tag-retain" className="text-sm font-normal text-foreground">
                {t('mqtt.tag.retain')}
              </Label>
            </div>
          </>
        )}
      </div>
      <FormErrorAlert message={errors.root?.server?.message} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('common.saving') : tag ? t('common.saveChanges') : t('mqtt.tag.add')}
        </Button>
      </div>
    </form>
  )
}
