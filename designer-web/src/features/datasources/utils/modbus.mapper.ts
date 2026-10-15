import type { TagPayload, TagUpdatePayload } from '@/features/tags/types'
import {
  MODBUS_CONFIG_VERSION,
  MODBUS_DEFAULT_CONNECTION_NAME,
  MODBUS_POLL_INTERVAL_MS,
  MODBUS_PORT,
  MODBUS_TAG_CONFIG_VERSION,
  MODBUS_TCP,
  MODBUS_TIMEOUT_MS,
  MODBUS_UNIT_ID,
  type ModbusArea,
  type ModbusByteOrder,
  type ModbusDataType,
} from '../constants/modbus.constants'
import type { ModbusConnectionFormValues, ModbusTagFormValues } from '../schemas/modbus.schema'
import type { Datasource, DatasourcePayload, DatasourceUpdatePayload } from '../types/datasource.types'
import type { ModbusConnectionConfig, ModbusReadRequest } from '../types/modbus.types'
import {
  dataTypesForArea,
  formatModbusAddress,
  isModbusDataType,
  isWritableArea,
  modbusConfigOf,
  modbusTagDecoding,
  parseModbusAddress,
  suggestedModbusTagName,
} from './modbus.utils'

export function toModbusConnectionFormValues(datasource: Datasource | null | undefined): ModbusConnectionFormValues {
  if (!datasource)
    return {
      name: MODBUS_DEFAULT_CONNECTION_NAME,
      host: '',
      port: MODBUS_PORT.default,
      unitId: MODBUS_UNIT_ID.default,
      timeoutMs: MODBUS_TIMEOUT_MS.default,
      pollIntervalMs: MODBUS_POLL_INTERVAL_MS.default,
    }
  const config = modbusConfigOf(datasource)
  return {
    name: datasource.name,
    host: config.host,
    port: config.port,
    unitId: config.unitId,
    timeoutMs: config.timeoutMs,
    pollIntervalMs: config.pollIntervalMs,
  }
}

function toModbusConfig(values: ModbusConnectionFormValues): ModbusConnectionConfig {
  return {
    configVersion: MODBUS_CONFIG_VERSION,
    host: values.host.trim(),
    port: values.port,
    unitId: values.unitId,
    timeoutMs: values.timeoutMs,
    pollIntervalMs: values.pollIntervalMs,
  }
}

export function toCreateModbusPayload(values: ModbusConnectionFormValues, now = Date.now()): DatasourcePayload {
  return {
    name: values.name.trim(),
    externalId: `modbus-tcp-${now}`,
    type: MODBUS_TCP,
    config: { ...toModbusConfig(values) },
  }
}

/** The full config is sent; the server normalizes it and drops a legacy endpoint. */
export function toUpdateModbusPayload(values: ModbusConnectionFormValues): DatasourceUpdatePayload {
  return { name: values.name.trim(), config: { ...toModbusConfig(values) } }
}

export interface ModbusTagSource {
  name: string
  address: string
  dataType: string
  access?: string | null
  unit?: string | null
  config?: Record<string, unknown> | null
}

const WRITABLE_ACCESS = new Set(['WRITE', 'READ_WRITE'])

export function toModbusTagFormValues(tag: ModbusTagSource | null | undefined): ModbusTagFormValues {
  const address = tag ? parseModbusAddress(tag.address) : null
  const area: ModbusArea = address?.area ?? 'HR'
  const offset = address?.offset ?? 0
  const dataType = tag?.dataType.toUpperCase()
  const decoding = modbusTagDecoding(tag?.config)
  return {
    name: tag?.name ?? suggestedModbusTagName(area, offset),
    area,
    offset,
    dataType: isModbusDataType(dataType) ? dataType : 'INT16',
    byteOrder: decoding.byteOrder,
    scale: decoding.scale,
    valueOffset: decoding.valueOffset,
    unit: tag?.unit ?? '',
    writable: isWritableArea(area) && WRITABLE_ACCESS.has((tag?.access ?? '').toUpperCase()),
  }
}

/** Empty row to type a new tag by hand; selects start on usable values. */
export function emptyModbusTagValues(area: ModbusArea = 'HR'): ModbusTagFormValues {
  return {
    ...toModbusTagFormValues(null),
    name: '',
    area,
    offset: Number.NaN,
    dataType: dataTypesForArea(area)[0],
  }
}

function decodingConfig(dataType: ModbusDataType, byteOrder: ModbusByteOrder, scale: number, valueOffset: number) {
  return dataType === 'BOOL'
    ? { configVersion: MODBUS_TAG_CONFIG_VERSION, byteOrder: 'ABCD' as const, scale: 1, valueOffset: 0 }
    : { configVersion: MODBUS_TAG_CONFIG_VERSION, byteOrder, scale, valueOffset }
}

/**
 * Tag payload for POST /tags or /tags/bulk. The server derives `externalId`
 * from address and type; it is sent for compatibility with the DTO.
 */
export function toModbusTagPayload(values: ModbusTagFormValues, projectId: string, datasourceId: string): TagPayload {
  const address = formatModbusAddress(values.area, values.offset)
  const unit = values.unit?.trim()
  return {
    projectId,
    datasourceId,
    externalId: `${address}:${values.dataType}`,
    name: values.name.trim(),
    address,
    dataType: values.dataType,
    access: values.writable && isWritableArea(values.area) ? 'READ_WRITE' : 'READ',
    ...(unit ? { unit } : {}),
    metadata: { modbus: decodingConfig(values.dataType, values.byteOrder, values.scale, values.valueOffset) },
  }
}

/** Update payload; an emptied unit is cleared (null). */
export function toModbusTagUpdatePayload(values: ModbusTagFormValues, datasourceId: string): TagUpdatePayload {
  const { externalId, name, address, dataType, access, unit, metadata } = toModbusTagPayload(values, '', datasourceId)
  return { datasourceId, externalId, name, address, dataType, access, unit: unit ?? null, metadata }
}

/** Read request that previews a tag exactly as it will be decoded. */
export function toModbusPreviewRequest(values: ModbusTagFormValues): ModbusReadRequest {
  return values.dataType === 'BOOL'
    ? { area: values.area, offset: values.offset, dataType: 'BOOL' }
    : {
        area: values.area,
        offset: values.offset,
        dataType: values.dataType,
        byteOrder: values.byteOrder,
        scale: values.scale,
        valueOffset: values.valueOffset,
      }
}
