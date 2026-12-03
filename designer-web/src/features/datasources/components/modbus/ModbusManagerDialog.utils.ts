import type { Tag } from '@/features/tags/types'
import { type ModbusArea } from '../../constants/modbus.constants'
import type { ModbusTagFormValues } from '../../schemas/modbus.schema'
import {
  isModbusDataType,
  modbusRangeLabel,
  modbusTagDecoding,
  parseModbusAddress,
  type ModbusStatusKind,
} from '../../utils/modbus.utils'

export type SortField = 'name' | 'address' | 'value'
export type AreaFilter = 'ALL' | ModbusArea
/** A new row typed by hand, not saved yet. */
export interface DraftRow {
  key: string
  values: ModbusTagFormValues
}

export const AREA_CHIP: Record<ModbusArea, string> = {
  HR: 'bg-primary/10 text-primary ring-primary/20',
  IR: 'bg-primary/10 text-primary ring-primary/20',
  CO: 'bg-warning/10 text-warning ring-warning/20',
  DI: 'bg-success/10 text-success ring-success/20',
}

/** Dot on the connection icon; nothing while untested so the header stays quiet. */
export const STATUS_DOT: Partial<Record<ModbusStatusKind, string>> = {
  testing: 'bg-info animate-pulse',
  readOk: 'bg-success',
  tcpOnly: 'bg-warning',
  exception: 'bg-warning',
  timeout: 'bg-destructive',
  refused: 'bg-destructive',
  config: 'bg-destructive',
  error: 'bg-destructive',
}

export interface TagRow {
  tag: Tag
  area: ModbusArea | null
  offset: number
  addressLabel: string
  dataType: string
  scale: number
  valueOffset: number
}

export function toTagRow(tag: Tag): TagRow {
  const address = parseModbusAddress(tag.address)
  const dataType = tag.dataType.toUpperCase()
  const decoding = modbusTagDecoding(tag.config)
  return {
    tag,
    area: address?.area ?? null,
    offset: address?.offset ?? 0,
    addressLabel: address
      ? modbusRangeLabel(address.area, address.offset, isModbusDataType(dataType) ? dataType : 'INT16')
      : tag.address,
    dataType,
    scale: decoding.scale,
    valueOffset: decoding.valueOffset,
  }
}

/** "× 0,1 − 2"; empty when the raw value is used as is. */
export function conversionLabel(row: TagRow, locale: string): string {
  if (row.dataType === 'BOOL' || (row.scale === 1 && row.valueOffset === 0)) return ''
  const format = (value: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 6 }).format(value)
  const parts: string[] = []
  if (row.scale !== 1) parts.push(`× ${format(row.scale)}`)
  if (row.valueOffset !== 0) parts.push(`${row.valueOffset < 0 ? '−' : '+'} ${format(Math.abs(row.valueOffset))}`)
  return parts.join(' ')
}
