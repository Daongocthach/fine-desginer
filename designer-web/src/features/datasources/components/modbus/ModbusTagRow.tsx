import { Fragment, useCallback, useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { useFieldError } from '@/common/components/form'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { TableCell, TableRow } from '@/common/components/ui/table'
import { toast } from '@/common/components/ui/sonner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useCreateTag, useUpdateTag } from '@/features/tags/hooks/useTags'
import type { Tag, TagValueState } from '@/features/tags/types'
import { cn } from '@/utils/cn'
import {
  MODBUS_AREAS,
  MODBUS_MAX_ADDRESS,
  type ModbusArea,
  type ModbusDataType,
} from '../../constants/modbus.constants'
import {
  createModbusTagSchema,
  MODBUS_TAG_NAME_MAX_LENGTH,
  MODBUS_TAG_UNIT_MAX_LENGTH,
  type ModbusTagFormValues,
} from '../../schemas/modbus.schema'
import type { Datasource } from '../../types'
import { modbusApiErrorMessage } from '../../utils/modbus-messages.utils'
import {
  emptyModbusTagValues,
  toModbusTagFormValues,
  toModbusTagPayload,
  toModbusTagUpdatePayload,
} from '../../utils/modbus.mapper'
import { byteOrdersFor, dataTypesForArea, isWritableArea, modbusWidth } from '../../utils/modbus.utils'
import { LiveCells } from './ModbusLiveCells'
import { ModbusTagRowActions } from './ModbusTagRowActions'

/** Columns of the editable tag table (name … actions). */
export const MODBUS_TAG_TABLE_COLUMNS = 10

const FIELD_ORDER = [
  'name',
  'area',
  'offset',
  'dataType',
  'byteOrder',
  'scale',
  'valueOffset',
  'unit',
  'writable',
] as const

const CELL = 'px-1.5 py-1.5 align-top'
const CONTROL = 'h-8 rounded-lg px-2 text-xs'
const TRIGGER = 'h-8 gap-1 rounded-lg px-2 font-mono text-xs [&_svg]:size-3.5'

interface ModbusTagRowProps {
  rowKey: string
  projectId: string
  datasource: Datasource
  /** Saved tag; null for a new row. */
  tag: Tag | null
  /** Initial values of a new row. */
  draftValues?: ModbusTagFormValues
  /** All tags of the connection, for duplicate checks. */
  allTags: readonly Tag[]
  reading?: TagValueState
  autoFocus?: boolean
  onSaved: (rowKey: string, tag: Tag) => void
  onRemoveDraft: (rowKey: string) => void
  onDelete: (tag: Tag) => void
  onDirtyChange: (rowKey: string, dirty: boolean) => void
  /** Lets the manager save every changed row at once. */
  registerSave: (rowKey: string, save: (() => Promise<boolean>) | null) => void
}

/**
 * One tag edited in place: every field is a control in the row, saved with
 * the row's check button or Enter. A new row is a blank draft until saved.
 */
export function ModbusTagRow({
  rowKey,
  projectId,
  datasource,
  tag,
  draftValues,
  allTags,
  reading,
  autoFocus,
  onSaved,
  onRemoveDraft,
  onDelete,
  onDirtyChange,
  registerSave,
}: ModbusTagRowProps) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const tagId = tag?.id
  const schema = useMemo(
    () =>
      createModbusTagSchema(
        allTags
          .filter((other) => other.id !== tagId)
          .map(({ id, name, address, dataType }) => ({ id, name, address, dataType })),
      ),
    [allTags, tagId],
  )
  // Only the first values count; a saved tag resets the form itself.
  const [defaultValues] = useState(() => (tag ? toModbusTagFormValues(tag) : (draftValues ?? emptyModbusTagValues())))
  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    setFocus,
    getValues,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<ModbusTagFormValues>({
    resolver: zodResolver(schema),
    defaultValues,
    shouldFocusError: false,
  })
  const values = useWatch({ control }) as ModbusTagFormValues
  const createTag = useCreateTag()
  const updateTag = useUpdateTag()
  const pending = isSubmitting || createTag.isPending || updateTag.isPending
  const isDraft = tag === null

  const area = values.area ?? 'HR'
  const dataType = values.dataType ?? 'INT16'
  const byteOrders = byteOrdersFor(dataType)
  const name = tag?.name ?? values.name ?? ''

  useEffect(() => onDirtyChange(rowKey, isDirty), [isDirty, onDirtyChange, rowKey])
  useEffect(() => () => onDirtyChange(rowKey, false), [onDirtyChange, rowKey])
  useEffect(() => {
    if (autoFocus) setFocus('name')
  }, [autoFocus, setFocus])

  const save = useCallback(
    () =>
      new Promise<boolean>((resolve) => {
        void handleSubmit(
          async (formValues) => {
            try {
              const saved = tag
                ? await updateTag.mutateAsync({
                    id: tag.id,
                    projectId,
                    payload: toModbusTagUpdatePayload(formValues, datasource.id),
                  })
                : await createTag.mutateAsync(toModbusTagPayload(formValues, projectId, datasource.id))
              reset(toModbusTagFormValues(saved))
              onSaved(rowKey, saved)
              resolve(true)
            } catch (error) {
              // The draft stays in the row.
              setError('root.server', { message: modbusApiErrorMessage(t, error, t('modbus.tag.toast.saveFailed')) })
              resolve(false)
            }
          },
          (fieldErrors) => {
            const first = FIELD_ORDER.find((field) => fieldErrors[field])
            if (first) setFocus(first)
            resolve(false)
          },
        )()
      }),
    [createTag, datasource.id, handleSubmit, onSaved, projectId, reset, rowKey, setError, setFocus, t, tag, updateTag],
  )

  useEffect(() => {
    registerSave(rowKey, save)
    return () => registerSave(rowKey, null)
  }, [registerSave, rowKey, save])

  const submit = async () => {
    if (pending) return
    if (await save()) toast.success(isDraft ? t('modbus.tag.toast.created') : t('modbus.tag.toast.updated'))
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTableRowElement>) => {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return
    event.preventDefault()
    void submit()
  }

  const messages = FIELD_ORDER.flatMap((field) => {
    const message = fieldError(errors[field])
    return message ? [message] : []
  })
  const serverError = errors.root?.server?.message
  const width = modbusWidth(dataType)
  const unsaved = isDraft || isDirty

  return (
    <Fragment>
      <TableRow
        data-state={unsaved ? 'selected' : undefined}
        aria-label={isDraft ? t('modbus.manager.newRow') : name}
        aria-busy={pending || undefined}
        onKeyDown={onKeyDown}
        className={cn(
          'group border-border/70',
          unsaved && 'bg-primary/5 hover:bg-primary/[0.07] data-[state=selected]:bg-primary/5',
          messages.length + (serverError ? 1 : 0) > 0 && 'border-b-0',
        )}
      >
        <TableCell className={cn(CELL, 'pl-3')}>
          <SimpleTooltip content={fieldError(errors.name) || undefined}>
            <Input
              aria-label={t('modbus.tag.name')}
              placeholder={t('modbus.tag.name')}
              maxLength={MODBUS_TAG_NAME_MAX_LENGTH}
              aria-invalid={errors.name ? true : undefined}
              className={cn(CONTROL, 'font-medium')}
              disabled={pending}
              {...register('name')}
            />
          </SimpleTooltip>
        </TableCell>

        <TableCell className={CELL}>
          <div className="flex gap-1">
            <Controller
              control={control}
              name="area"
              render={({ field, fieldState }) => (
                <Select
                  value={field.value}
                  disabled={pending}
                  onValueChange={(next) => {
                    field.onChange(next)
                    const allowed = dataTypesForArea(next as ModbusArea)
                    if (!allowed.includes(getValues('dataType')))
                      setValue('dataType', allowed[0], { shouldDirty: true, shouldValidate: true })
                    if (!isWritableArea(next as ModbusArea) && getValues('writable'))
                      setValue('writable', false, { shouldDirty: true })
                  }}
                >
                  <SimpleTooltip content={t(`modbus.areas.${field.value}`)}>
                    <SelectTrigger
                      ref={field.ref}
                      aria-label={t('modbus.tag.area')}
                      aria-invalid={fieldState.error ? true : undefined}
                      onBlur={field.onBlur}
                      className={cn(TRIGGER, 'w-[4.25rem] shrink-0')}
                    >
                      <SelectValue>{field.value}</SelectValue>
                    </SelectTrigger>
                  </SimpleTooltip>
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
            <SimpleTooltip content={fieldError(errors.offset) || t('modbus.tag.offsetHint')}>
              <Input
                aria-label={t('modbus.tag.offset')}
                placeholder={t('modbus.tag.offset')}
                type="number"
                inputMode="numeric"
                min={0}
                max={MODBUS_MAX_ADDRESS}
                aria-invalid={errors.offset ? true : undefined}
                className={cn(CONTROL, 'w-[4.75rem] font-mono tabular-nums')}
                disabled={pending}
                {...register('offset', { valueAsNumber: true })}
              />
            </SimpleTooltip>
          </div>
        </TableCell>

        <TableCell className={CELL}>
          <Controller
            control={control}
            name="dataType"
            render={({ field, fieldState }) => (
              <Select
                value={field.value}
                disabled={pending}
                onValueChange={(next) => {
                  field.onChange(next)
                  const orders = byteOrdersFor(next as ModbusDataType)
                  if (orders.length && !orders.includes(getValues('byteOrder')))
                    setValue('byteOrder', 'ABCD', { shouldDirty: true })
                }}
              >
                <SimpleTooltip content={fieldError(fieldState.error) || undefined}>
                  <SelectTrigger
                    ref={field.ref}
                    aria-label={t('modbus.tag.dataType')}
                    aria-invalid={fieldState.error ? true : undefined}
                    onBlur={field.onBlur}
                    className={cn(TRIGGER, 'w-[6.25rem]')}
                  >
                    <SelectValue>{field.value}</SelectValue>
                  </SelectTrigger>
                </SimpleTooltip>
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
        </TableCell>

        <TableCell className={CELL}>
          {byteOrders.length > 0 ? (
            <Controller
              control={control}
              name="byteOrder"
              render={({ field, fieldState }) => (
                <Select value={field.value} onValueChange={field.onChange} disabled={pending}>
                  <SimpleTooltip content={t(`modbus.byteOrders.${width === 2 ? field.value : `${field.value}_16`}`)}>
                    <SelectTrigger
                      ref={field.ref}
                      aria-label={t('modbus.tag.byteOrder')}
                      aria-invalid={fieldState.error ? true : undefined}
                      onBlur={field.onBlur}
                      className={cn(TRIGGER, 'w-[5rem]')}
                    >
                      <SelectValue>{width === 2 ? field.value : field.value.slice(0, 2)}</SelectValue>
                    </SelectTrigger>
                  </SimpleTooltip>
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
          ) : (
            <Placeholder />
          )}
        </TableCell>

        <TableCell className={CELL}>
          {dataType === 'BOOL' ? (
            <Placeholder />
          ) : (
            <div className="flex items-center gap-1 font-mono text-2xs text-muted-foreground">
              <span aria-hidden="true">×</span>
              <SimpleTooltip content={fieldError(errors.scale) || t('modbus.tag.scaleHint')}>
                <Input
                  aria-label={t('modbus.tag.scale')}
                  type="number"
                  step="any"
                  inputMode="decimal"
                  aria-invalid={errors.scale ? true : undefined}
                  className={cn(CONTROL, 'w-[4.25rem] font-mono tabular-nums')}
                  disabled={pending}
                  {...register('scale', { valueAsNumber: true })}
                />
              </SimpleTooltip>
              <span aria-hidden="true">+</span>
              <SimpleTooltip content={fieldError(errors.valueOffset) || t('modbus.tag.valueOffsetHint')}>
                <Input
                  aria-label={t('modbus.tag.valueOffset')}
                  type="number"
                  step="any"
                  inputMode="decimal"
                  aria-invalid={errors.valueOffset ? true : undefined}
                  className={cn(CONTROL, 'w-[4.25rem] font-mono tabular-nums')}
                  disabled={pending}
                  {...register('valueOffset', { valueAsNumber: true })}
                />
              </SimpleTooltip>
            </div>
          )}
        </TableCell>

        <TableCell className={CELL}>
          <Input
            aria-label={t('modbus.tag.unit')}
            placeholder={t('modbus.tag.unitPlaceholder')}
            maxLength={MODBUS_TAG_UNIT_MAX_LENGTH}
            aria-invalid={errors.unit ? true : undefined}
            className={cn(CONTROL, 'w-[4.5rem]')}
            disabled={pending}
            {...register('unit')}
          />
        </TableCell>

        <TableCell className={cn(CELL, 'text-center')}>
          <Controller
            control={control}
            name="writable"
            render={({ field }) => (
              <SimpleTooltip
                content={isWritableArea(area) ? t('modbus.tag.allowWrite') : t('modbus.tag.writeReadOnlyArea')}
              >
                <span className="inline-flex">
                  <Checkbox
                    ref={field.ref}
                    checked={field.value}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                    onBlur={field.onBlur}
                    disabled={pending || !isWritableArea(area)}
                    aria-label={t('modbus.tag.allowWrite')}
                    className="mt-2"
                  />
                </span>
              </SimpleTooltip>
            )}
          />
        </TableCell>

        <LiveCells reading={reading} unit={isDraft ? undefined : (tag?.unit ?? undefined)} draft={isDraft} />

        <TableCell className={cn(CELL, 'pr-2')}>
          <ModbusTagRowActions
            rowKey={rowKey}
            tag={tag}
            name={name}
            isDraft={isDraft}
            isDirty={isDirty}
            unsaved={unsaved}
            pending={pending}
            onSubmit={() => void submit()}
            onRevert={() => reset()}
            onRemoveDraft={onRemoveDraft}
            onDelete={onDelete}
          />
        </TableCell>
      </TableRow>

      {(messages.length > 0 || serverError) && (
        <TableRow className={cn('border-border/70 hover:bg-transparent', unsaved && 'bg-primary/5 hover:bg-primary/5')}>
          <TableCell colSpan={MODBUS_TAG_TABLE_COLUMNS} className="px-3 pt-0 pb-2">
            <p role="alert" className="text-2xs leading-relaxed text-destructive">
              {[...new Set(messages), ...(serverError ? [serverError] : [])].join(' · ')}
            </p>
          </TableCell>
        </TableRow>
      )}
    </Fragment>
  )
}

function Placeholder() {
  return <span className="block pt-2 pl-2 font-mono text-xs text-muted-foreground opacity-60">—</span>
}

export { LiveCells } from './ModbusLiveCells'
