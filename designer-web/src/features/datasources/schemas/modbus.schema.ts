import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'
import { integerInRange, optionalText, requiredText } from '@/utils/schema.utils'
import { CONNECTION_NAME_MAX_LENGTH } from '../constants/connection-protocols.constants'
import {
  MODBUS_AREAS,
  MODBUS_BAUD_RATES,
  MODBUS_BYTE_ORDERS,
  MODBUS_DATA_BITS,
  MODBUS_DATA_TYPES,
  MODBUS_MAX_ADDRESS,
  MODBUS_PARITIES,
  MODBUS_POLL_INTERVAL_MS,
  MODBUS_PORT,
  MODBUS_READ_MAX_BITS,
  MODBUS_READ_MAX_REGISTERS,
  MODBUS_RTU_UNIT_ID,
  MODBUS_SERIAL_PATH_PATTERN,
  MODBUS_STOP_BITS,
  MODBUS_TIMEOUT_MS,
  MODBUS_TRANSPORTS,
  MODBUS_UNIT_ID,
} from '../constants/modbus.constants'
import type { Datasource } from '../types/datasource.types'
import { hasDuplicateName, normalizeConnectionName } from '../utils/connection.utils'
import {
  byteOrdersFor,
  dataTypesForArea,
  isBitArea,
  hasModbusAddress,
  isIpv4,
  isModbusDatasource,
  isSerialTransport,
  isWritableArea,
  modbusConfigOf,
  modbusDeviceKey,
  modbusWidth,
} from '../utils/modbus.utils'

/** Tag names: the server limit of CreateTagDto. */
export const MODBUS_TAG_NAME_MAX_LENGTH = 150
export const MODBUS_TAG_UNIT_MAX_LENGTH = 50

function oneOfNumbers(values: readonly number[]) {
  return z
    .number(validationMessage('validation.required'))
    .refine((value) => values.includes(value), validationMessage('validation.required'))
}

/**
 * Modbus connection form: Modbus TCP, or Modbus RTU/ASCII on a serial port or
 * through a TCP gateway. Names are unique in the project; one device (address
 * and unit) is used by one connection only. Fields of the other transport are
 * kept but not validated.
 */
export function createModbusConnectionSchema(others: readonly Datasource[]) {
  return z
    .object({
      name: requiredText(CONNECTION_NAME_MAX_LENGTH).refine((name) => !hasDuplicateName(others, name), {
        message: validationMessage('connections.form.duplicateName'),
      }),
      transport: z.enum(MODBUS_TRANSPORTS),
      host: z.string().trim(),
      port: z.number(),
      path: z.string().trim(),
      baudRate: oneOfNumbers(MODBUS_BAUD_RATES),
      dataBits: oneOfNumbers(MODBUS_DATA_BITS),
      parity: z.enum(MODBUS_PARITIES),
      stopBits: oneOfNumbers(MODBUS_STOP_BITS),
      unitId: integerInRange(MODBUS_UNIT_ID.min, MODBUS_UNIT_ID.max),
      timeoutMs: integerInRange(MODBUS_TIMEOUT_MS.min, MODBUS_TIMEOUT_MS.max),
      pollIntervalMs: integerInRange(MODBUS_POLL_INTERVAL_MS.min, MODBUS_POLL_INTERVAL_MS.max),
    })
    .superRefine((values, context) => {
      const issue = (path: string, message: string) => context.addIssue({ code: 'custom', path: [path], message })
      if (isSerialTransport(values.transport)) {
        if (!values.path) issue('path', validationMessage('validation.required'))
        else if (!MODBUS_SERIAL_PATH_PATTERN.test(values.path) || values.path.includes('..'))
          issue('path', validationMessage('modbus.form.invalidPath'))
      } else {
        if (!values.host) issue('host', validationMessage('validation.required'))
        else if (!isIpv4(values.host)) issue('host', validationMessage('modbus.form.invalidHost'))
        const port = integerInRange(MODBUS_PORT.min, MODBUS_PORT.max).safeParse(values.port)
        if (!port.success) issue('port', port.error.issues[0].message)
      }
      if (values.transport !== 'TCP' && values.unitId < MODBUS_RTU_UNIT_ID.min)
        issue('unitId', validationMessage('validation.min', { min: MODBUS_RTU_UNIT_ID.min }))
      if (values.transport !== 'TCP' && values.unitId > MODBUS_RTU_UNIT_ID.max)
        issue('unitId', validationMessage('validation.max', { max: MODBUS_RTU_UNIT_ID.max }))
      if (!hasModbusAddress(values)) return
      const key = modbusDeviceKey(values)
      const taken = others.some((item) => {
        if (!isModbusDatasource(item)) return false
        const config = modbusConfigOf(item)
        return hasModbusAddress(config) && modbusDeviceKey(config) === key
      })
      if (taken)
        issue(isSerialTransport(values.transport) ? 'path' : 'host', validationMessage('modbus.form.duplicateEndpoint'))
    })
}

export type ModbusConnectionFormValues = z.input<ReturnType<typeof createModbusConnectionSchema>>

/** Existing tags of the connection, for duplicate checks. */
export interface ModbusTagIdentity {
  id: string
  name: string
  address: string
  dataType: string
}

/**
 * Add/edit form of one Modbus tag. `offset` is the zero-based protocol
 * address; `valueOffset` is the constant added after scaling.
 */
export function createModbusTagSchema(others: readonly ModbusTagIdentity[]) {
  const names = new Set(others.map((tag) => normalizeConnectionName(tag.name)))
  const points = new Set(others.map((tag) => `${tag.address}:${tag.dataType.toUpperCase()}`))
  return z
    .object({
      name: requiredText(MODBUS_TAG_NAME_MAX_LENGTH).refine((name) => !names.has(normalizeConnectionName(name)), {
        message: validationMessage('modbus.tag.duplicateName'),
      }),
      area: z.enum(MODBUS_AREAS),
      offset: integerInRange(0, MODBUS_MAX_ADDRESS),
      dataType: z.enum(MODBUS_DATA_TYPES),
      byteOrder: z.enum(MODBUS_BYTE_ORDERS),
      scale: z
        .number(validationMessage('validation.required'))

        .refine((value) => value !== 0, validationMessage('modbus.tag.scaleZero')),
      valueOffset: z.number(validationMessage('validation.required')),
      unit: optionalText(MODBUS_TAG_UNIT_MAX_LENGTH),
      /** Widgets may write the tag (access READ_WRITE); CO and HR only. */
      writable: z.boolean(),
    })
    .superRefine((values, context) => {
      if (values.writable && !isWritableArea(values.area))
        context.addIssue({
          code: 'custom',
          path: ['writable'],
          message: validationMessage('modbus.tag.writeReadOnlyArea'),
        })
      if (!dataTypesForArea(values.area).includes(values.dataType))
        context.addIssue({
          code: 'custom',
          path: ['dataType'],
          message: validationMessage(isBitArea(values.area) ? 'modbus.tag.boolOnly' : 'modbus.tag.noBool'),
        })
      const last = values.offset + modbusWidth(values.dataType) - 1
      if (Number.isInteger(values.offset) && last > MODBUS_MAX_ADDRESS)
        context.addIssue({
          code: 'custom',
          path: ['offset'],
          message: validationMessage('modbus.tag.endPastMax', { last, max: MODBUS_MAX_ADDRESS }),
        })
      if (values.dataType !== 'BOOL' && !byteOrdersFor(values.dataType).includes(values.byteOrder))
        context.addIssue({
          code: 'custom',
          path: ['byteOrder'],
          message: validationMessage('modbus.tag.byteOrder16'),
        })
      if (points.has(`${values.area}:${values.offset}:${values.dataType}`))
        context.addIssue({
          code: 'custom',
          path: ['offset'],
          message: validationMessage('modbus.tag.duplicateAddress'),
        })
    })
}

export type ModbusTagFormValues = z.input<ReturnType<typeof createModbusTagSchema>>

/** Range of the register reader. */
export const modbusRangeSchema = z
  .object({
    area: z.enum(MODBUS_AREAS),
    offset: integerInRange(0, MODBUS_MAX_ADDRESS),
    // The limit depends on the area and is checked below.
    quantity: integerInRange(1, MODBUS_MAX_ADDRESS + 1),
  })
  .superRefine((values, context) => {
    const max = isBitArea(values.area) ? MODBUS_READ_MAX_BITS : MODBUS_READ_MAX_REGISTERS
    if (values.quantity > max)
      context.addIssue({ code: 'custom', path: ['quantity'], message: validationMessage('validation.max', { max }) })
    else if (values.offset + values.quantity - 1 > MODBUS_MAX_ADDRESS)
      context.addIssue({
        code: 'custom',
        path: ['quantity'],
        message: validationMessage('modbus.reader.rangePastMax', { max: MODBUS_MAX_ADDRESS }),
      })
  })

export type ModbusRangeFormValues = z.input<typeof modbusRangeSchema>
