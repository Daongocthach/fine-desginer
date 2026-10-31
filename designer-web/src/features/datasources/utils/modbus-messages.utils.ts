import type { TFunction } from 'i18next'
import { roundDecimals } from '@/features/tags/utils/tag-values.utils'
import { ApiError, getErrorMessage } from '@/services/api'
import type { ModbusConnectionConfig, ModbusReadResult, ModbusTestResult } from '../types/modbus.types'
import { modbusStatusKind, type ModbusStatusKind } from './modbus.utils'

/** Short status text (sidebar, badges). */
export function modbusStatusLabel(t: TFunction, kind: ModbusStatusKind): string {
  return t(`modbus.status.${kind}`)
}

function rangeText(probe: { area: string; offset: number; quantity: number } | null | undefined): string {
  if (!probe) return ''
  return probe.quantity > 1
    ? `${probe.area} ${probe.offset}–${probe.offset + probe.quantity - 1}`
    : `${probe.area} ${probe.offset}`
}

/** Name of a Modbus exception, e.g. "Illegal data address", in the current language. */
export function modbusExceptionText(t: TFunction, name: string | undefined, code: number | undefined): string {
  const key = name ?? 'UNKNOWN_EXCEPTION'
  return t(`modbus.exceptions.${key}`, { defaultValue: t('modbus.exceptions.UNKNOWN_EXCEPTION', { code }), code })
}

/**
 * Explanation of a test result: what worked, what failed and what to check.
 * TCP and Modbus are reported separately, so an open socket never reads as a
 * successful Modbus read.
 */
export function describeModbusTest(
  t: TFunction,
  result: ModbusTestResult,
  config: Pick<ModbusConnectionConfig, 'port' | 'timeoutMs' | 'unitId'>,
): string {
  const range = rangeText(result.modbus.probe)
  const tcpOk = result.modbus.tcp.ok
  switch (result.status) {
    case 'READ_OK':
      return result.modbus.probe?.source === 'TAG'
        ? t('modbus.test.detail.readOkTag', { range, name: result.modbus.probe.tagName ?? '' })
        : t('modbus.test.detail.readOk', { range })
    case 'TCP_OK':
      return t('modbus.test.detail.tcpOnly')
    case 'MODBUS_EXCEPTION':
      return t('modbus.test.detail.exception', {
        range,
        exception: modbusExceptionText(t, result.exceptionName, result.exceptionCode),
        code: result.exceptionCode ?? '?',
      })
    case 'TIMEOUT':
      return tcpOk
        ? t('modbus.test.detail.timeoutModbus', { timeout: config.timeoutMs, unitId: config.unitId })
        : t('modbus.test.detail.timeoutTcp', { timeout: config.timeoutMs })
    case 'CONNECTION_REFUSED':
      return t('modbus.test.detail.refused', { port: config.port })
    case 'HOST_UNREACHABLE':
      return t('modbus.test.detail.unreachable')
    case 'CONFIG_ERROR':
      return t('modbus.test.detail.config', {
        field: result.errorField
          ? t(`modbus.form.fields.${result.errorField}`, { defaultValue: result.errorField })
          : '',
      })
    case 'HOST_NOT_ALLOWED':
      return t('modbus.test.detail.hostNotAllowed')
    case 'PORT_NOT_ALLOWED':
      return t('modbus.test.detail.portNotAllowed')
    case 'PORT_NOT_FOUND':
      return t('modbus.test.detail.portNotFound')
    case 'PORT_BUSY':
      return t('modbus.test.detail.portBusy')
    case 'INVALID_RESPONSE':
      return t('modbus.test.detail.invalidResponse')
    case 'CONNECTION_CLOSED':
      return t('modbus.test.detail.closed')
    case 'BUSY':
      return t('modbus.test.detail.busy')
    default:
      return t('modbus.test.detail.network')
  }
}

/** Severity of a test result for colours and live regions. */
export function modbusTestTone(result: Pick<ModbusTestResult, 'status'>): 'success' | 'warning' | 'error' {
  const kind = modbusStatusKind(result)
  if (kind === 'readOk') return 'success'
  if (kind === 'tcpOnly' || kind === 'exception') return 'warning'
  return 'error'
}

/** Error of a manual read, or null when it succeeded. */
export function describeModbusRead(
  t: TFunction,
  result: ModbusReadResult,
  config: Pick<ModbusConnectionConfig, 'port' | 'timeoutMs' | 'unitId'>,
): string | null {
  if (result.status === 'OK') return null
  if (result.status === 'MODBUS_EXCEPTION')
    return t('modbus.read.exception', {
      exception: modbusExceptionText(t, result.exceptionName, result.exceptionCode),
      code: result.exceptionCode ?? '?',
    })
  if (result.status === 'TIMEOUT') return t('modbus.read.timeout', { timeout: config.timeoutMs, unitId: config.unitId })
  if (result.status === 'CONNECTION_REFUSED') return t('modbus.test.detail.refused', { port: config.port })
  return t(`modbus.read.errors.${result.status}`, { defaultValue: t('modbus.test.detail.network') })
}

const API_CODES = new Set([
  'MODBUS_CONFIG_INVALID',
  'MODBUS_TAG_INVALID',
  'MODBUS_TAG_DUPLICATE',
  'TAG_NAME_DUPLICATE',
  'MODBUS_TEST_RATE_LIMITED',
  'MODBUS_INVALID_REQUEST',
  'CONNECTION_NAME_TAKEN',
  'CONNECTION_ENDPOINT_TAKEN',
])

/** Server errors of Modbus actions in the current language (raw message as detail). */
export function modbusApiErrorMessage(t: TFunction, error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.code && API_CODES.has(error.code)) return t(`modbus.apiErrors.${error.code}`, { message: error.message })
    if (error.status === 429) return t('modbus.apiErrors.MODBUS_TEST_RATE_LIMITED')
  }
  return getErrorMessage(error, fallback)
}

/** Quality of a tag reading in the current language. */
export function modbusQualityLabel(t: TFunction, quality: string | undefined): string {
  if (!quality) return t('modbus.quality.none')
  const upper = quality.toUpperCase()
  if (upper === 'GOOD') return t('modbus.quality.GOOD')
  return t(`modbus.quality.${upper}`, {
    defaultValue: upper.startsWith('GOOD')
      ? t('modbus.quality.GOOD')
      : upper.startsWith('UNCERTAIN')
        ? t('modbus.quality.UNCERTAIN')
        : quality,
  })
}

export function modbusQualityTone(quality: string | undefined): 'good' | 'uncertain' | 'bad' | 'none' {
  if (!quality) return 'none'
  const upper = quality.toUpperCase()
  if (upper.startsWith('GOOD')) return 'good'
  if (upper.startsWith('UNCERTAIN')) return 'uncertain'
  return 'bad'
}

/** A value as the tables show it, numbers with at most `maxDecimals` decimals; no reading yet is "—", never 0. */
export function formatModbusValue(value: unknown, locale: string, maxDecimals = 6): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '—'
    // Rounded first, so a small negative value shows as 0 rather than "-0".
    return new Intl.NumberFormat(locale, { maximumFractionDigits: maxDecimals }).format(
      roundDecimals(value, maxDecimals),
    )
  }
  return String(value)
}

/** Time of day with seconds, in the current language. */
export function formatModbusTime(iso: string | undefined, locale: string): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(date)
}
