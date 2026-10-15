import { ModbusDirectWrite } from './ModbusDirectWrite'
import { useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { toast } from '@/common/components/ui/sonner'
import { cn } from '@/utils/cn'
import { useCreateTags } from '@/features/tags/hooks/useTags'
import type { Tag, TagBulkPayload } from '@/features/tags/types'
import {
  MODBUS_AREAS,
  MODBUS_BULK_MAX_TAGS,
  MODBUS_READ_MAX_BITS,
  MODBUS_READ_MAX_REGISTERS,
  MODBUS_TAG_CONFIG_VERSION,
  type ModbusArea,
  type ModbusByteOrder,
  type ModbusDataType,
} from '../../constants/modbus.constants'
import { useModbusRead } from '../../hooks/useModbus'
import { modbusRangeSchema, MODBUS_TAG_NAME_MAX_LENGTH, type ModbusRangeFormValues } from '../../schemas/modbus.schema'
import type { Datasource, ModbusReadResult } from '../../types'
import {
  describeModbusRead,
  formatModbusTime,
  formatModbusValue,
  modbusApiErrorMessage,
} from '../../utils/modbus-messages.utils'
import {
  byteOrdersFor,
  dataTypesForArea,
  formatHexWord,
  formatModbusAddress,
  isBitArea,
  modbusConfigOf,
  modbusRangeLabel,
  modbusRangeRows,
  modbusWidth,
  suggestedModbusTagName,
} from '../../utils/modbus.utils'

interface ModbusRegisterReaderProps {
  projectId: string
  datasource: Datasource
  existingTags: readonly Tag[]
  canEdit: boolean
  onCreated: (count: number) => void
}

interface RowDraft {
  selected: boolean
  name: string
}

const nameKey = (value: string) => value.normalize('NFKC').trim().toLowerCase()

/**
 * Reads a bounded address range on request and turns chosen values into
 * tags. 32-bit types take two registers per value, so a word is never saved
 * as a 32-bit tag on its own. Nothing is scanned automatically.
 */
export function ModbusRegisterReader({
  projectId,
  datasource,
  existingTags,
  canEdit,
  onCreated,
}: ModbusRegisterReaderProps) {
  const { t, i18n } = useTranslation()
  const fieldError = useFieldError()
  const config = modbusConfigOf(datasource)
  const read = useModbusRead(projectId, datasource.id)
  const createTags = useCreateTags()
  const {
    control,
    register,
    handleSubmit,
    setFocus,
    formState: { errors },
  } = useForm<ModbusRangeFormValues>({
    resolver: zodResolver(modbusRangeSchema),
    defaultValues: { area: 'HR', offset: 0, quantity: 10 },
    shouldFocusError: false,
  })
  const area = useWatch({ control, name: 'area' })
  const [result, setResult] = useState<ModbusReadResult | null>(null)
  const [dataType, setDataType] = useState<ModbusDataType>('UINT16')
  const [byteOrder, setByteOrder] = useState<ModbusByteOrder>('ABCD')
  const [drafts, setDrafts] = useState<Record<number, RowDraft>>({})
  const [saveError, setSaveError] = useState<string>()

  const effectiveType: ModbusDataType = isBitArea(result?.area ?? area) ? 'BOOL' : dataType
  const rows = useMemo(
    () => (result && result.status === 'OK' ? modbusRangeRows(result, effectiveType, byteOrder) : []),
    [byteOrder, effectiveType, result],
  )
  const rowArea: ModbusArea = result?.area ?? area
  const draftOf = (offset: number): RowDraft =>
    drafts[offset] ?? { selected: false, name: suggestedModbusTagName(rowArea, offset) }
  const patchDraft = (offset: number, patch: Partial<RowDraft>) =>
    setDrafts((current) => ({ ...current, [offset]: { ...draftOf(offset), ...patch } }))

  const takenNames = useMemo(() => new Set(existingTags.map((tag) => nameKey(tag.name))), [existingTags])
  const takenAddresses = useMemo(
    () => new Set(existingTags.map((tag) => `${tag.address}:${tag.dataType.toUpperCase()}`)),
    [existingTags],
  )
  const selectedRows = rows.filter((row) => !row.incomplete && row.value !== undefined && draftOf(row.offset).selected)

  /** Problem of a row that would be created, or undefined. */
  const rowProblem = (offset: number): string | undefined => {
    const draft = draftOf(offset)
    const name = draft.name.trim()
    if (!name) return t('validation.required')
    if (takenNames.has(nameKey(name))) return t('modbus.tag.duplicateName')
    const selectedSame = selectedRows.filter(
      (row) => row.offset !== offset && nameKey(draftOf(row.offset).name) === nameKey(name),
    )
    if (selectedSame.length) return t('modbus.reader.duplicateInSelection')
    if (takenAddresses.has(`${formatModbusAddress(rowArea, offset)}:${effectiveType}`))
      return t('modbus.tag.duplicateAddress')
    return undefined
  }
  const problems = selectedRows.map((row) => rowProblem(row.offset))
  const hasProblem = problems.some(Boolean)

  const readRange = handleSubmit(
    async (values) => {
      setSaveError(undefined)
      try {
        const response = await read.mutateAsync({ area: values.area, offset: values.offset, quantity: values.quantity })
        setResult(response)
        setDrafts({})
        // Types must fit the area; keep the choice when it still does.
        if (!dataTypesForArea(values.area).includes(dataType)) setDataType(dataTypesForArea(values.area)[0])
      } catch {
        setResult(null)
      }
    },
    (fieldErrors) => {
      const first = (['area', 'offset', 'quantity'] as const).find((field) => fieldErrors[field])
      if (first) setFocus(first)
    },
  )

  const selectAll = (checked: boolean) =>
    setDrafts((current) => {
      const next = { ...current }
      for (const row of rows) {
        if (row.incomplete) continue
        next[row.offset] = { ...(current[row.offset] ?? draftOf(row.offset)), selected: checked }
      }
      return next
    })

  const save = async () => {
    if (!result || hasProblem || !selectedRows.length || createTags.isPending) return
    setSaveError(undefined)
    const payload: TagBulkPayload = {
      projectId,
      datasourceId: datasource.id,
      tags: selectedRows.map((row) => {
        const address = formatModbusAddress(rowArea, row.offset)
        return {
          externalId: `${address}:${effectiveType}`,
          name: draftOf(row.offset).name.trim(),
          address,
          dataType: effectiveType,
          access: 'READ',
          metadata: {
            modbus: {
              configVersion: MODBUS_TAG_CONFIG_VERSION,
              byteOrder: effectiveType === 'BOOL' ? 'ABCD' : byteOrder,
              scale: 1,
              valueOffset: 0,
            },
          },
        }
      }),
    }
    try {
      await createTags.mutateAsync(payload)
      toast.success(t('modbus.reader.toast.created', { count: payload.tags.length }))
      setDrafts({})
      onCreated(payload.tags.length)
    } catch (error) {
      // Nothing was created (one transaction); the draft stays as it is.
      setSaveError(modbusApiErrorMessage(t, error, t('modbus.reader.toast.failed')))
    }
  }

  const maxQuantity = isBitArea(area) ? MODBUS_READ_MAX_BITS : MODBUS_READ_MAX_REGISTERS
  const readFailure = result ? describeModbusRead(t, result, config) : null
  const readError = read.error ? modbusApiErrorMessage(t, read.error, t('modbus.read.failed')) : undefined
  const orders = byteOrdersFor(effectiveType)
  const allSelectable = rows.filter((row) => !row.incomplete)
  const allSelected = allSelectable.length > 0 && allSelectable.every((row) => draftOf(row.offset).selected)
  const someSelected = allSelectable.some((row) => draftOf(row.offset).selected)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 space-y-3 px-5 pt-4 pb-3">
        <form
          onSubmit={(event) => void readRange(event)}
          noValidate
          className="grid grid-cols-2 items-start gap-3 sm:grid-cols-[19rem_8rem_8rem_max-content]"
        >
          <Controller
            control={control}
            name="area"
            render={({ field, fieldState }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger
                  ref={field.ref}
                  id="modbus-reader-area"
                  label={t('modbus.tag.area')}
                  error={fieldError(fieldState.error)}
                  onBlur={field.onBlur}
                  containerClassName="col-span-2 sm:col-span-1"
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
          <Input
            id="modbus-reader-offset"
            label={t('modbus.tag.offset')}
            type="number"
            inputMode="numeric"
            min={0}
            className="font-mono"
            error={fieldError(errors.offset)}
            {...register('offset', { valueAsNumber: true })}
          />
          <Input
            id="modbus-reader-quantity"
            label={t('modbus.reader.quantity')}
            type="number"
            inputMode="numeric"
            min={1}
            max={maxQuantity}
            className="font-mono"
            hint={errors.quantity ? undefined : t('modbus.reader.quantityHint', { max: maxQuantity })}
            error={fieldError(errors.quantity)}
            {...register('quantity', { valueAsNumber: true })}
          />
          <Button type="submit" disabled={read.isPending} className="col-span-2 sm:col-span-1 sm:mt-[22px]">
            {read.isPending ? t('modbus.status.testing') : t('modbus.tag.readTest')}
          </Button>
        </form>
        {readError && <FormErrorAlert message={readError} />}
        {readFailure && <FormErrorAlert message={readFailure} />}
      </div>

      {result?.status !== 'OK' ? (
        <div className="flex min-h-0 flex-1 items-center justify-center px-5 pb-5">
          <div className="flex max-w-md flex-col items-center rounded-2xl border border-dashed border-border px-8 py-10 text-center">
            <h3 className="text-sm font-semibold text-foreground">{t('modbus.reader.emptyTitle')}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('modbus.reader.explanation')}</p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex shrink-0 flex-wrap items-end gap-3 border-t border-border px-5 py-3">
            {!isBitArea(result.area) && (
              <>
                <Select
                  value={dataType}
                  onValueChange={(next) => {
                    setDataType(next as ModbusDataType)
                    setDrafts({})
                    if (!byteOrdersFor(next as ModbusDataType).includes(byteOrder)) setByteOrder('ABCD')
                  }}
                >
                  <SelectTrigger id="modbus-reader-type" label={t('modbus.reader.decodeAs')} containerClassName="w-56">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {dataTypesForArea(result.area).map((item) => (
                      <SelectItem key={item} value={item}>
                        {t(`modbus.dataTypes.${item}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {orders.length > 0 && (
                  <Select value={byteOrder} onValueChange={(next) => setByteOrder(next as ModbusByteOrder)}>
                    <SelectTrigger id="modbus-reader-order" label={t('modbus.tag.byteOrder')} containerClassName="w-72">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {orders.map((item) => (
                        <SelectItem key={item} value={item}>
                          {t(`modbus.byteOrders.${modbusWidth(effectiveType) === 2 ? item : `${item}_16`}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </>
            )}
            <p className="ml-auto pb-2 text-[11px] text-muted-foreground tabular-nums">
              {t('modbus.reader.readAt', {
                time: formatModbusTime(result.timestamp, i18n.language),
                latency: result.latencyMs,
              })}
            </p>
          </div>

          <div className="min-h-0 flex-1 overflow-auto px-5">
            <div className="overflow-hidden rounded-xl border border-border">
              <Table wrapperClassName="overflow-visible">
                <TableHeader className="sticky top-0 z-10 bg-muted/70 backdrop-blur">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-10 w-10 px-3">
                      <Checkbox
                        checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                        onCheckedChange={(checked) => selectAll(checked === true)}
                        aria-label={t('modbus.reader.selectAll')}
                        disabled={!canEdit}
                      />
                    </TableHead>
                    <TableHead className="h-10 w-36 px-3">{t('modbus.columns.address')}</TableHead>
                    <TableHead className="h-10 w-40 px-3">{t('modbus.reader.rawWords')}</TableHead>
                    <TableHead className="h-10 w-36 px-3 text-right">{t('modbus.columns.value')}</TableHead>
                    <TableHead className="h-10 min-w-44 px-3">{t('modbus.columns.name')}</TableHead>
                    {canEdit && (
                      <TableHead className="w-10">
                        <span className="sr-only">{t('modbus.directWrite.title')}</span>
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => {
                    const draft = draftOf(row.offset)
                    const problem = draft.selected && !row.incomplete ? rowProblem(row.offset) : undefined
                    const selectable = canEdit && !row.incomplete
                    const range = modbusRangeLabel(rowArea, row.offset, effectiveType)
                    return (
                      <TableRow
                        key={row.offset}
                        data-state={draft.selected ? 'selected' : undefined}
                        onClick={selectable ? () => patchDraft(row.offset, { selected: !draft.selected }) : undefined}
                        className={cn(
                          'border-border/70',
                          selectable && 'cursor-pointer',
                          draft.selected && 'bg-primary/5 hover:bg-primary/10',
                        )}
                      >
                        <TableCell className="px-3 py-2" onClick={(event) => event.stopPropagation()}>
                          <Checkbox
                            checked={draft.selected}
                            disabled={!selectable}
                            onCheckedChange={(checked) => patchDraft(row.offset, { selected: checked === true })}
                            aria-label={t('modbus.reader.selectRow', { range })}
                          />
                        </TableCell>
                        <TableCell className="px-3 py-2 font-mono text-xs whitespace-nowrap text-foreground">
                          {range}
                        </TableCell>
                        <TableCell className="px-3 py-2 font-mono text-xs text-muted-foreground">
                          {row.bit !== undefined ? (row.bit ? '1' : '0') : row.words.map(formatHexWord).join(' ')}
                        </TableCell>
                        <TableCell
                          className={cn(
                            'px-3 py-2 text-right font-mono tabular-nums',
                            row.incomplete ? 'text-xs text-muted-foreground' : 'font-semibold text-foreground',
                          )}
                        >
                          {row.incomplete ? t('modbus.reader.incomplete') : formatModbusValue(row.value, i18n.language)}
                        </TableCell>
                        <TableCell
                          className="px-3 py-1.5"
                          onClick={(event) => draft.selected && event.stopPropagation()}
                        >
                          {draft.selected ? (
                            <Input
                              // A label that is always present keeps the input mounted when an error appears.
                              label={t('modbus.reader.nameOf', { range })}
                              labelClassName="sr-only"
                              value={draft.name}
                              maxLength={MODBUS_TAG_NAME_MAX_LENGTH}
                              onChange={(event) => patchDraft(row.offset, { name: event.target.value })}
                              error={problem}
                              className="h-8 rounded-lg text-xs"
                            />
                          ) : (
                            !row.incomplete && (
                              <span className="flex h-8 items-center text-xs text-muted-foreground/70">
                                {draft.name}
                              </span>
                            )
                          )}
                        </TableCell>
                        {canEdit && (
                          <TableCell className="px-1" onClick={(event) => event.stopPropagation()}>
                            {!row.incomplete && (rowArea === 'HR' || rowArea === 'CO') && (
                              <ModbusDirectWrite
                                projectId={projectId}
                                datasourceId={datasource.id}
                                target={{ area: rowArea, offset: row.offset, dataType: effectiveType, byteOrder }}
                                currentValue={row.value}
                                onWritten={async () => {
                                  try {
                                    const response = await read.mutateAsync({
                                      area: result.area,
                                      offset: result.offset,
                                      quantity: result.quantity,
                                    })
                                    setResult(response)
                                  } catch {
                                    /* Read errors are displayed above the table. */
                                  }
                                }}
                              />
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="shrink-0 space-y-2 border-t border-border px-5 py-3">
            {selectedRows.length > MODBUS_BULK_MAX_TAGS && (
              <p role="alert" className="text-xs text-destructive">
                {t('modbus.reader.tooMany', { max: MODBUS_BULK_MAX_TAGS })}
              </p>
            )}
            <FormErrorAlert message={saveError} />
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                {selectedRows.length
                  ? t('modbus.reader.selected', { count: selectedRows.length })
                  : t('modbus.reader.selectHint')}
              </p>
              <Button
                type="button"
                onClick={() => void save()}
                disabled={
                  !canEdit ||
                  !selectedRows.length ||
                  hasProblem ||
                  selectedRows.length > MODBUS_BULK_MAX_TAGS ||
                  createTags.isPending
                }
                aria-busy={createTags.isPending}
              >
                {createTags.isPending ? t('common.saving') : t('modbus.reader.addN', { count: selectedRows.length })}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
