import { useEffect, useMemo, useState } from 'react'
import { Controller, useForm, useWatch, type FieldErrors } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { BookOpenCheck, Info, X } from 'lucide-react'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { Switch } from '@/common/components/ui/switch'
import { useCreateTag, useUpdateTag } from '@/features/tags/hooks/useTags'
import type { Tag } from '@/features/tags/types'
import {
  MODBUS_AREAS,
  MODBUS_MAX_ADDRESS,
  type ModbusArea,
  type ModbusDataType,
} from '../../constants/modbus.constants'
import { useModbusRead } from '../../hooks/useModbus'
import {
  createModbusTagSchema,
  MODBUS_TAG_NAME_MAX_LENGTH,
  MODBUS_TAG_UNIT_MAX_LENGTH,
  type ModbusTagFormValues,
} from '../../schemas/modbus.schema'
import type { Datasource, ModbusReadResult } from '../../types'
import {
  describeModbusRead,
  formatModbusTime,
  formatModbusValue,
  modbusApiErrorMessage,
  modbusQualityLabel,
} from '../../utils/modbus-messages.utils'
import {
  toModbusPreviewRequest,
  toModbusTagFormValues,
  toModbusTagPayload,
  toModbusTagUpdatePayload,
} from '../../utils/modbus.mapper'
import {
  byteOrdersFor,
  dataTypesForArea,
  formatHexWord,
  isBitArea,
  isWritableArea,
  modbusConfigOf,
  modbusRangeLabel,
  modbusWidth,
} from '../../utils/modbus.utils'

interface ModbusTagPanelProps {
  projectId: string
  datasource: Datasource
  /** Tag being edited; null to add one. */
  tag: Tag | null
  /** Other tags of the connection, for duplicate checks. */
  otherTags: readonly Tag[]
  canEdit: boolean
  onClose: () => void
  onSaved: (tag: Tag) => void
  onDirtyChange: (dirty: boolean) => void
}

const SECTION_TITLE = 'text-[11px] font-semibold tracking-wider text-muted-foreground uppercase'

const FIELD_ORDER = ['name', 'area', 'offset', 'dataType', 'byteOrder', 'scale', 'valueOffset', 'unit'] as const
const ADDRESS_FIELDS = ['area', 'offset', 'dataType', 'byteOrder', 'scale', 'valueOffset'] as const

/**
 * Side panel of the Modbus manager to add or edit one tag, with a test read
 * showing the raw and converted value. A tag can be saved while the PLC is
 * offline; it is then simply not verified.
 */
export function ModbusTagPanel({
  projectId,
  datasource,
  tag,
  otherTags,
  canEdit,
  onClose,
  onSaved,
  onDirtyChange,
}: ModbusTagPanelProps) {
  const { t, i18n } = useTranslation()
  const fieldError = useFieldError()
  const config = modbusConfigOf(datasource)
  const schema = useMemo(
    () => createModbusTagSchema(otherTags.map(({ id, name, address, dataType }) => ({ id, name, address, dataType }))),
    [otherTags],
  )
  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    setFocus,
    getValues,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<ModbusTagFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toModbusTagFormValues(tag),
    shouldFocusError: false,
  })
  const values = useWatch({ control }) as ModbusTagFormValues
  const createTag = useCreateTag()
  const updateTag = useUpdateTag()
  const read = useModbusRead(projectId, datasource.id)
  const [preview, setPreview] = useState<{ key: string; result: ModbusReadResult } | null>(null)
  const pending = isSubmitting || createTag.isPending || updateTag.isPending

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange])
  useEffect(() => () => onDirtyChange(false), [onDirtyChange])

  const area = values.area ?? 'HR'
  const dataType = values.dataType ?? 'INT16'
  const offset = Number.isInteger(values.offset) ? values.offset : null
  const byteOrders = byteOrdersFor(dataType)
  const previewKey = JSON.stringify(toModbusPreviewRequest(values))
  // A preview made with other settings no longer describes this tag.
  const currentPreview = preview?.key === previewKey ? preview.result : null
  const previewOutdated = preview !== null && preview.key !== previewKey

  const focusFirstError = (fieldErrors: FieldErrors<ModbusTagFormValues>) => {
    const first = FIELD_ORDER.find((field) => fieldErrors[field])
    if (first) setFocus(first)
  }

  /**
   * Reads the tag once. Only the address and decoding must be valid: a taken
   * name or address does not stop a test read.
   */
  const runPreview = async () => {
    const current = getValues()
    const parsed = createModbusTagSchema([]).safeParse({ ...current, name: current.name.trim() || 'preview' })
    if (!parsed.success) {
      const invalid = new Map<string, string>()
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0])
        if (!invalid.has(field)) invalid.set(field, issue.message)
      }
      for (const [field, message] of invalid) setError(field as keyof ModbusTagFormValues, { message })
      const first = ADDRESS_FIELDS.find((field) => invalid.has(field))
      if (first) setFocus(first)
      return
    }
    const request = toModbusPreviewRequest(current)
    try {
      const result = await read.mutateAsync(request)
      setPreview({ key: JSON.stringify(request), result })
    } catch {
      setPreview(null)
    }
  }

  const onSubmit = handleSubmit(async (formValues) => {
    if (pending || !canEdit) return
    try {
      const saved = tag
        ? await updateTag.mutateAsync({
            id: tag.id,
            projectId,
            payload: toModbusTagUpdatePayload(formValues, datasource.id),
          })
        : await createTag.mutateAsync(toModbusTagPayload(formValues, projectId, datasource.id))
      toast.success(tag ? t('modbus.tag.toast.updated') : t('modbus.tag.toast.created'))
      onDirtyChange(false)
      onSaved(saved)
    } catch (error) {
      // The draft stays in the form.
      setError('root.server', { message: modbusApiErrorMessage(t, error, t('modbus.tag.toast.saveFailed')) })
    }
  }, focusFirstError)

  const previewError = currentPreview ? describeModbusRead(t, currentPreview, config) : null
  const readError = read.error ? modbusApiErrorMessage(t, read.error, t('modbus.read.failed')) : undefined

  const width = modbusWidth(dataType)
  const scale = Number.isFinite(values.scale) ? values.scale : 1
  const valueOffset = Number.isFinite(values.valueOffset) ? values.valueOffset : 0
  const formatNumber = (value: number) =>
    new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 6 }).format(value)

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      aria-labelledby="modbus-tag-panel-title"
      className="flex h-full min-h-0 flex-col"
    >
      <div className="flex shrink-0 items-start justify-between gap-2 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <h3 id="modbus-tag-panel-title" className="text-sm font-semibold text-foreground">
            {tag ? t('modbus.tag.editTitle') : t('modbus.tag.addTitle')}
          </h3>
          <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
            {offset !== null && offset >= 0 ? modbusRangeLabel(area, offset, dataType) : area} · {dataType}
          </p>
        </div>
        <Button type="button" variant="ghost" size="icon-xs" onClick={onClose} aria-label={t('modbus.tag.closePanel')}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <fieldset disabled={!canEdit} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <Input
            id="modbus-tag-name"
            label={t('modbus.tag.name')}
            required
            maxLength={MODBUS_TAG_NAME_MAX_LENGTH}
            error={fieldError(errors.name)}
            {...register('name')}
          />
          <Input
            enableSymbols
            id="modbus-tag-unit"
            label={t('modbus.tag.unit')}
            placeholder={t('modbus.tag.unitPlaceholder')}
            maxLength={MODBUS_TAG_UNIT_MAX_LENGTH}
            error={fieldError(errors.unit)}
            {...register('unit')}
          />
        </div>

        <section aria-labelledby="modbus-tag-address-title" className="space-y-3">
          <h4 id="modbus-tag-address-title" className={SECTION_TITLE}>
            {t('modbus.tag.sectionAddress')}
          </h4>
          <Controller
            control={control}
            name="area"
            render={({ field, fieldState }) => (
              <Select
                value={field.value}
                onValueChange={(next) => {
                  field.onChange(next)
                  const allowed = dataTypesForArea(next as ModbusArea)
                  if (!allowed.includes(getValues('dataType')))
                    setValue('dataType', allowed[0], { shouldDirty: true, shouldValidate: true })
                  if (!isWritableArea(next as ModbusArea) && getValues('writable'))
                    setValue('writable', false, { shouldDirty: true, shouldValidate: true })
                }}
              >
                <SelectTrigger
                  ref={field.ref}
                  id="modbus-tag-area"
                  label={t('modbus.tag.area')}
                  required
                  error={fieldError(fieldState.error)}
                  onBlur={field.onBlur}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MODBUS_AREAS.map((item) => (
                    <SelectItem key={item} value={item}>
                      {t(`modbus.areas.${item}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <div className="grid grid-cols-[7rem_1fr] gap-3">
            <Input
              id="modbus-tag-offset"
              label={t('modbus.tag.offset')}
              type="number"
              inputMode="numeric"
              required
              min={0}
              max={MODBUS_MAX_ADDRESS}
              className="font-mono"
              error={fieldError(errors.offset)}
              {...register('offset', { valueAsNumber: true })}
            />
            <Controller
              control={control}
              name="dataType"
              render={({ field, fieldState }) => (
                <Select
                  value={field.value}
                  onValueChange={(next) => {
                    field.onChange(next)
                    const orders = byteOrdersFor(next as ModbusDataType)
                    if (orders.length && !orders.includes(getValues('byteOrder')))
                      setValue('byteOrder', 'ABCD', { shouldDirty: true })
                  }}
                >
                  <SelectTrigger
                    ref={field.ref}
                    id="modbus-tag-type"
                    label={t('modbus.tag.dataType')}
                    required
                    error={fieldError(fieldState.error)}
                    onBlur={field.onBlur}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {dataTypesForArea(area).map((item) => (
                      <SelectItem key={item} value={item}>
                        {t(`modbus.dataTypes.${item}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          {byteOrders.length > 0 && (
            <Controller
              control={control}
              name="byteOrder"
              render={({ field, fieldState }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    ref={field.ref}
                    id="modbus-tag-order"
                    label={t('modbus.tag.byteOrder')}
                    error={fieldError(fieldState.error)}
                    onBlur={field.onBlur}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {byteOrders.map((item) => (
                      <SelectItem key={item} value={item}>
                        {t(`modbus.byteOrders.${width === 2 ? item : `${item}_16`}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          )}
          <div className="flex gap-2 rounded-lg bg-muted/60 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
            <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            <p aria-live="polite">
              {offset !== null && offset >= 0 && (
                <>
                  <span className="font-medium text-foreground">
                    {t(isBitArea(area) ? 'modbus.tag.rangeBit' : 'modbus.tag.range', {
                      range: modbusRangeLabel(area, offset, dataType),
                      count: width,
                    })}
                  </span>{' '}
                </>
              )}
              {t('modbus.tag.offsetHint')}
              {width === 2 && <> {t('modbus.tag.wordOrderHint')}</>}
            </p>
          </div>
        </section>

        {dataType !== 'BOOL' && (
          <section aria-labelledby="modbus-tag-scale-title" className="space-y-3">
            <h4 id="modbus-tag-scale-title" className={SECTION_TITLE}>
              {t('modbus.tag.sectionConversion')}
            </h4>
            <div className="grid grid-cols-2 gap-3">
              <Input
                id="modbus-tag-scale"
                label={t('modbus.tag.scale')}
                type="number"
                step="any"
                inputMode="decimal"
                className="font-mono"
                error={fieldError(errors.scale)}
                {...register('scale', { valueAsNumber: true })}
              />
              <Input
                id="modbus-tag-value-offset"
                label={t('modbus.tag.valueOffset')}
                type="number"
                step="any"
                inputMode="decimal"
                className="font-mono"
                error={fieldError(errors.valueOffset)}
                {...register('valueOffset', { valueAsNumber: true })}
              />
            </div>
            <p className="rounded-lg border border-dashed border-border px-3 py-2 font-mono text-[11px] text-muted-foreground">
              {t('modbus.tag.formula', { scale: formatNumber(scale), offset: formatNumber(valueOffset) })}
            </p>
          </section>
        )}

        <section
          aria-labelledby="modbus-tag-preview-title"
          className="space-y-2.5 rounded-xl border border-border bg-background p-3"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 id="modbus-tag-preview-title" className="text-xs font-semibold text-foreground">
              {t('modbus.tag.preview')}
            </h4>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => void runPreview()}
              disabled={read.isPending}
            >
              <BookOpenCheck className="size-3.5" aria-hidden="true" />
              {read.isPending ? t('modbus.status.testing') : t('modbus.tag.readTest')}
            </Button>
          </div>
          {previewOutdated && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">{t('modbus.tag.previewOutdated')}</p>
          )}
          {readError && (
            <p role="alert" className="text-xs text-destructive">
              {readError}
            </p>
          )}
          {previewError && (
            <p role="alert" className="text-xs text-destructive">
              {previewError}
            </p>
          )}
          {currentPreview && !previewError && (
            <div className="space-y-2">
              <p className="font-mono text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                {formatModbusValue(currentPreview.decoded?.value, i18n.language)}
                {values.unit ? (
                  <span className="ml-1 text-sm font-normal text-muted-foreground">{values.unit}</span>
                ) : null}
              </p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11px]">
                <dt className="text-muted-foreground">{t('modbus.tag.rawValue')}</dt>
                <dd className="font-mono break-all">
                  {currentPreview.decoded ? formatModbusValue(currentPreview.decoded.rawValue, i18n.language) : '—'}
                  {currentPreview.registers && (
                    <span className="ml-2 text-muted-foreground">
                      {currentPreview.registers.map(formatHexWord).join(' ')}
                    </span>
                  )}
                </dd>
                <dt className="text-muted-foreground">{t('modbus.columns.quality')}</dt>
                <dd>{modbusQualityLabel(t, currentPreview.quality)}</dd>
                <dt className="text-muted-foreground">{t('modbus.tag.timestamp')}</dt>
                <dd className="tabular-nums">{formatModbusTime(currentPreview.timestamp, i18n.language)}</dd>
              </dl>
            </div>
          )}
          {!currentPreview && !read.isPending && !readError && (
            <p className="text-[11px] text-muted-foreground">{t('modbus.tag.notVerified')}</p>
          )}
        </section>
        <FormErrorAlert message={errors.root?.server?.message} />
      </fieldset>

      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border bg-background px-4 py-3">
        {isWritableArea(area) ? (
          <Controller
            control={control}
            name="writable"
            render={({ field }) => (
              <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <Switch
                  ref={field.ref}
                  size="sm"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  onBlur={field.onBlur}
                  disabled={!canEdit}
                  aria-describedby="modbus-tag-access-hint"
                />
                <span id="modbus-tag-access-hint">
                  {field.value ? t('modbus.tag.accessReadWrite') : t('modbus.tag.allowWrite')}
                </span>
              </label>
            )}
          />
        ) : (
          <span className="text-[11px] text-muted-foreground" title={t('modbus.tag.writeReadOnlyArea')}>
            {t('modbus.tag.accessRead')}
          </span>
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={pending || !canEdit} aria-busy={pending}>
            {pending ? t('common.saving') : tag ? t('common.saveChanges') : t('modbus.tag.add')}
          </Button>
        </div>
      </div>
    </form>
  )
}
