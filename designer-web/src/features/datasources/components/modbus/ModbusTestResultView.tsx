import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'
import type { ModbusConnectionConfig, ModbusTestResult } from '../../types'
import {
  describeModbusTest,
  formatModbusTime,
  formatModbusValue,
  modbusQualityLabel,
  modbusTestTone,
} from '../../utils/modbus-messages.utils'
import { formatHexWord } from '../../utils/modbus.utils'
import type { ModbusStatusView } from '../../hooks/useModbusStatus'
import { ModbusStatusBadge } from './ModbusStatusBadge'

interface ModbusTestResultViewProps {
  status: ModbusStatusView
  config: ModbusConnectionConfig
  className?: string
}

const TONE = {
  success: 'border-emerald-500/30 bg-emerald-500/5',
  warning: 'border-amber-500/30 bg-amber-500/5',
  error: 'border-destructive/30 bg-destructive/5',
} as const

/**
 * Result of the last connection test, in the dialog (not only as a toast):
 * the status, what it means, and when / how fast it was checked.
 */
export function ModbusTestResultView({ status, config, className }: ModbusTestResultViewProps) {
  const { t, i18n } = useTranslation()
  const result: ModbusTestResult | null = status.result
  if (!result || status.kind === 'testing')
    return (
      <div className={cn('rounded-xl border border-dashed border-border px-3 py-2.5', className)} role="status">
        <ModbusStatusBadge kind={status.kind} label={status.label} />
      </div>
    )
  const tone = modbusTestTone(result)
  const read = result.modbus.read
  return (
    <div
      className={cn('rounded-xl border px-3 py-2.5', TONE[tone], className)}
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live="polite"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ModbusStatusBadge kind={status.kind} label={status.label} />
        <span className="text-[11px] text-muted-foreground tabular-nums">
          {t('modbus.test.meta', {
            time: formatModbusTime(result.checkedAt, i18n.language),
            latency: result.latencyMs,
          })}
        </span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-foreground">{describeModbusTest(t, result, config)}</p>
      {status.kind === 'stale' && (
        <p className="mt-1 text-[11px] text-muted-foreground">{t('modbus.test.staleHint')}</p>
      )}
      {read?.ok && (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11px]">
          {read.value !== undefined && (
            <>
              <dt className="text-muted-foreground">{t('modbus.test.value')}</dt>
              <dd className="font-mono font-semibold">{formatModbusValue(read.value, i18n.language)}</dd>
              <dt className="text-muted-foreground">{t('modbus.columns.quality')}</dt>
              <dd>{modbusQualityLabel(t, read.quality)}</dd>
            </>
          )}
          {read.registers && (
            <>
              <dt className="text-muted-foreground">{t('modbus.test.registers')}</dt>
              <dd className="font-mono break-all">{read.registers.map(formatHexWord).join(' ')}</dd>
            </>
          )}
          {read.bits && (
            <>
              <dt className="text-muted-foreground">{t('modbus.test.bits')}</dt>
              <dd className="font-mono break-all">{read.bits.map((bit) => (bit ? 1 : 0)).join(' ')}</dd>
            </>
          )}
          {result.modbus.tcp.latencyMs !== undefined && (
            <>
              <dt className="text-muted-foreground">{t('modbus.test.tcpLatency')}</dt>
              <dd className="tabular-nums">{t('modbus.test.ms', { value: result.modbus.tcp.latencyMs })}</dd>
            </>
          )}
          <dt className="text-muted-foreground">{t('modbus.test.readLatency')}</dt>
          <dd className="tabular-nums">{t('modbus.test.ms', { value: read.latencyMs })}</dd>
        </dl>
      )}
    </div>
  )
}
