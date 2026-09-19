import { useState } from 'react'
import { AlertCircle, AlertTriangle, BellRing, CheckCheck, Clock, Info, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/sonner'
import { cn } from '@/lib/utils'

interface AlarmItem {
  id: string
  title: string
  tag: string
  value: string
  threshold: string
  severity: 'CRITICAL' | 'WARNING' | 'INFO'
  timestamp: string
  status: 'ACTIVE' | 'ACKNOWLEDGED' | 'CLEARED'
}

const INITIAL_ALARMS: AlarmItem[] = [
  {
    id: 'ALM-001',
    title: 'Nhiệt độ buồng đốt vượt ngưỡng High-High',
    tag: 'Boiler.Temp_Zone1',
    value: '128.5 °C',
    threshold: '> 120.0 °C',
    severity: 'CRITICAL',
    timestamp: 'Vừa xảy ra',
    status: 'ACTIVE',
  },
  {
    id: 'ALM-002',
    title: 'Áp suất đường ống hơi dao động',
    tag: 'Steam.Pressure_Main',
    value: '14.2 bar',
    threshold: '> 12.0 bar',
    severity: 'WARNING',
    timestamp: '4 phút trước',
    status: 'ACTIVE',
  },
  {
    id: 'ALM-003',
    title: 'Tốc độ động cơ bơm cấp nước suy giảm',
    tag: 'Pump01.RPM_Feedback',
    value: '820 RPM',
    threshold: '< 1000 RPM',
    severity: 'WARNING',
    timestamp: '18 phút trước',
    status: 'ACKNOWLEDGED',
  },
  {
    id: 'ALM-004',
    title: 'Modbus Gateway kết nối lại thành công',
    tag: 'Gateway.Modbus_PLC01',
    value: 'Connected',
    threshold: 'Status change',
    severity: 'INFO',
    timestamp: '1 giờ trước',
    status: 'CLEARED',
  },
]

export default function ProjectAlarmsTab() {
  const [alarms, setAlarms] = useState<AlarmItem[]>(INITIAL_ALARMS)
  const [filter, setFilter] = useState<'all' | 'active' | 'history'>('all')

  const criticalCount = alarms.filter((a) => a.severity === 'CRITICAL' && a.status === 'ACTIVE').length
  const warningCount = alarms.filter((a) => a.severity === 'WARNING' && a.status === 'ACTIVE').length
  const infoCount = alarms.filter((a) => a.severity === 'INFO' && a.status === 'ACTIVE').length

  const handleAcknowledge = (id: string) => {
    setAlarms((prev) => prev.map((alarm) => (alarm.id === id ? { ...alarm, status: 'ACKNOWLEDGED' as const } : alarm)))
    toast.success(`Đã xác nhận cảnh báo ${id}`)
  }

  const handleAcknowledgeAll = () => {
    setAlarms((prev) =>
      prev.map((alarm) => (alarm.status === 'ACTIVE' ? { ...alarm, status: 'ACKNOWLEDGED' as const } : alarm)),
    )
    toast.success('Đã xác nhận tất cả cảnh báo đang hoạt động.')
  }

  const filteredAlarms = alarms.filter((a) => {
    if (filter === 'active') return a.status === 'ACTIVE'
    if (filter === 'history') return a.status === 'ACKNOWLEDGED' || a.status === 'CLEARED'
    return true
  })

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex h-12 items-center justify-between border-b border-slate-200/80 bg-slate-50/50 px-3.5 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <div className="flex items-center gap-2">
          <BellRing size={15} className="text-blue-600 dark:text-blue-400" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white">Cảnh báo / Alarm</span>
          {criticalCount > 0 && (
            <span className="flex h-5 items-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white shadow-xs">
              {criticalCount}
            </span>
          )}
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={handleAcknowledgeAll}
          disabled={criticalCount + warningCount === 0}
          className="h-7 gap-1 border-slate-200/80 px-2 text-[11px] dark:border-slate-800"
        >
          <CheckCheck size={12} />
          <span>Xác nhận tất cả</span>
        </Button>
      </div>

      {/* Severity Counter Pills */}
      <div className="grid grid-cols-3 gap-1.5 border-b border-slate-200/80 bg-slate-50/30 p-2.5 dark:border-slate-800/80 dark:bg-[#080f1d]/50">
        <div className="flex items-center gap-1.5 rounded-lg border border-rose-500/20 bg-rose-500/10 p-1.5 text-center dark:bg-rose-500/15">
          <ShieldAlert size={14} className="text-rose-600 dark:text-rose-400" />
          <div className="min-w-0 text-left">
            <p className="text-[9px] font-bold uppercase text-rose-700 dark:text-rose-300">Critical</p>
            <p className="font-mono text-xs font-bold text-rose-900 dark:text-rose-100">{criticalCount}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/20 bg-amber-500/10 p-1.5 text-center dark:bg-amber-500/15">
          <AlertTriangle size={14} className="text-amber-600 dark:text-amber-400" />
          <div className="min-w-0 text-left">
            <p className="text-[9px] font-bold uppercase text-amber-700 dark:text-amber-300">Warning</p>
            <p className="font-mono text-xs font-bold text-amber-900 dark:text-amber-100">{warningCount}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border border-blue-500/20 bg-blue-500/10 p-1.5 text-center dark:bg-blue-500/15">
          <Info size={14} className="text-blue-600 dark:text-blue-400" />
          <div className="min-w-0 text-left">
            <p className="text-[9px] font-bold uppercase text-blue-700 dark:text-blue-300">Info</p>
            <p className="font-mono text-xs font-bold text-blue-900 dark:text-blue-100">{infoCount}</p>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex border-b border-slate-200/80 p-1.5 dark:border-slate-800/80">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={cn(
            'flex-1 rounded-md py-1 text-[11px] font-medium transition-colors',
            filter === 'all'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800',
          )}
        >
          Tất cả ({alarms.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('active')}
          className={cn(
            'flex-1 rounded-md py-1 text-[11px] font-medium transition-colors',
            filter === 'active'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800',
          )}
        >
          Đang kích hoạt ({alarms.filter((a) => a.status === 'ACTIVE').length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('history')}
          className={cn(
            'flex-1 rounded-md py-1 text-[11px] font-medium transition-colors',
            filter === 'history'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800',
          )}
        >
          Lịch sử ({alarms.filter((a) => a.status !== 'ACTIVE').length})
        </button>
      </div>

      {/* Alarms List */}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {filteredAlarms.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200/90 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Không có cảnh báo nào trong danh sách.
          </div>
        ) : (
          filteredAlarms.map((alarm) => {
            const isCritical = alarm.severity === 'CRITICAL'
            const isWarning = alarm.severity === 'WARNING'
            const isActive = alarm.status === 'ACTIVE'

            return (
              <div
                key={alarm.id}
                className={cn(
                  'rounded-xl border p-3 transition-all',
                  isCritical && isActive
                    ? 'border-rose-500/50 bg-rose-50/40 dark:border-rose-500/40 dark:bg-rose-950/20'
                    : isWarning && isActive
                      ? 'border-amber-500/50 bg-amber-50/40 dark:border-amber-500/40 dark:bg-amber-950/20'
                      : 'border-slate-200/80 bg-slate-50/30 dark:border-slate-800/80 dark:bg-[#0c1527]/40',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <div className="mt-0.5">
                      {isCritical ? (
                        <AlertCircle size={15} className="text-rose-600 dark:text-rose-400" />
                      ) : isWarning ? (
                        <AlertTriangle size={15} className="text-amber-600 dark:text-amber-400" />
                      ) : (
                        <Info size={15} className="text-blue-600 dark:text-blue-400" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">{alarm.title}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">{alarm.tag}</p>
                    </div>
                  </div>

                  <span
                    className={cn(
                      'rounded px-1.5 py-0.2 font-mono text-[9px] font-semibold uppercase',
                      isCritical
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                        : isWarning
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
                    )}
                  >
                    {alarm.severity}
                  </span>
                </div>

                <div className="mt-2.5 flex items-center justify-between rounded-lg bg-white/70 px-2 py-1 text-[10px] dark:bg-[#060b14]/70">
                  <span className="text-slate-500 dark:text-slate-400">
                    Giá trị: <strong className="font-mono text-slate-800 dark:text-slate-200">{alarm.value}</strong>
                  </span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">ĐK: {alarm.threshold}</span>
                </div>

                <div className="mt-2 flex items-center justify-between border-t border-slate-200/60 pt-1.5 text-[10px] text-slate-400 dark:border-slate-800/60">
                  <div className="flex items-center gap-1">
                    <Clock size={11} />
                    <span>{alarm.timestamp}</span>
                  </div>

                  {isActive ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleAcknowledge(alarm.id)}
                      className="h-6 gap-1 border-slate-200/90 px-2 text-[10px] text-slate-700 hover:text-blue-600 dark:border-slate-800 dark:text-slate-300 dark:hover:text-blue-300"
                    >
                      <CheckCheck size={11} />
                      <span>Xác nhận</span>
                    </Button>
                  ) : (
                    <span className="rounded bg-emerald-100 px-1.5 py-0.2 text-[9px] font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      {alarm.status === 'CLEARED' ? 'Đã giải tỏa' : 'Đã xác nhận'}
                    </span>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
