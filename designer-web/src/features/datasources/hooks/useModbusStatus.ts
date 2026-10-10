import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MODBUS_TEST_RESULT_TTL_MS } from '../constants/modbus.constants'
import type { Datasource, ModbusTestResult } from '../types'
import { formatModbusTime, modbusStatusLabel } from '../utils/modbus-messages.utils'
import { currentModbusTest, modbusStatusKind, type ModbusStatusKind } from '../utils/modbus.utils'

export interface ModbusStatusView {
  kind: ModbusStatusKind
  label: string
  /** Result that still describes the connection (possibly no longer fresh). */
  result: ModbusTestResult | null
}

/**
 * How a connection's status is shown: the last test while it is recent and was
 * made with the current host/port/unit, "checked at …" once it is older, and
 * "not tested" otherwise. An old result is never shown as online.
 */
export function modbusStatusView(
  t: Parameters<typeof modbusStatusLabel>[0],
  locale: string,
  datasource: Pick<Datasource, 'config'>,
  result: ModbusTestResult | null | undefined,
  testing: boolean,
  now = Date.now(),
): ModbusStatusView {
  if (testing) return { kind: 'testing', label: modbusStatusLabel(t, 'testing'), result: null }
  const current = currentModbusTest(result ?? undefined, datasource, now)
  if (!current) return { kind: 'untested', label: modbusStatusLabel(t, 'untested'), result: null }
  if (!current.fresh)
    return {
      kind: 'stale',
      label: t('modbus.status.checkedAt', { time: formatModbusTime(current.result.checkedAt, locale) }),
      result: current.result,
    }
  const kind = modbusStatusKind(current.result)
  return { kind, label: modbusStatusLabel(t, kind), result: current.result }
}

/** Re-renders when a fresh result turns stale. */
export function useModbusStatusView(
  datasource: Pick<Datasource, 'config'>,
  result: ModbusTestResult | null | undefined,
  testing: boolean,
): ModbusStatusView {
  const { t, i18n } = useTranslation()
  const [now, setNow] = useState(() => Date.now())
  const checkedAt = result ? Date.parse(result.checkedAt) : NaN
  useEffect(() => {
    if (!Number.isFinite(checkedAt)) return
    const remaining = checkedAt + MODBUS_TEST_RESULT_TTL_MS - Date.now()
    if (remaining <= 0) return
    const timer = setTimeout(() => setNow(Date.now()), remaining + 50)
    return () => clearTimeout(timer)
  }, [checkedAt])
  // A new result is evaluated against the current time, not the last timer tick.
  const at = Math.max(now, Number.isFinite(checkedAt) ? checkedAt : 0)
  return modbusStatusView(t, i18n.language, datasource, result, testing, at)
}
