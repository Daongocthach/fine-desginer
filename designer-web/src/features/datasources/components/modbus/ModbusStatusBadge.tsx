import { useTranslation } from 'react-i18next'
import {
  Ban,
  CheckCircle2,
  CircleDashed,
  Clock,
  Loader2,
  Plug,
  Settings2,
  Timer,
  TriangleAlert,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import { StatusBadge, type StatusBadgeTone } from '@/common/components/ui/status-badge'
import { cn } from '@/utils/cn'
import { modbusStatusLabel } from '../../utils/modbus-messages.utils'
import type { ModbusStatusKind } from '../../utils/modbus.utils'

const PRESENTATION: Record<ModbusStatusKind, { icon: LucideIcon; tone: StatusBadgeTone }> = {
  untested: { icon: CircleDashed, tone: 'muted' },
  testing: { icon: Loader2, tone: 'info' },
  stale: { icon: Clock, tone: 'muted' },
  readOk: { icon: CheckCircle2, tone: 'ok' },
  tcpOnly: { icon: Plug, tone: 'warn' },
  exception: { icon: TriangleAlert, tone: 'warn' },
  timeout: { icon: Timer, tone: 'bad' },
  refused: { icon: Ban, tone: 'bad' },
  config: { icon: Settings2, tone: 'bad' },
  error: { icon: XCircle, tone: 'bad' },
}

interface ModbusStatusBadgeProps {
  kind: ModbusStatusKind
  /** Text instead of the default label (e.g. "checked at 10:32"). */
  label?: string
  size?: 'sm' | 'default'
  className?: string
}

/** Connection status as icon + text (never colour alone). */
export function ModbusStatusBadge({ kind, label, size = 'default', className }: ModbusStatusBadgeProps) {
  const { t } = useTranslation()
  const { icon: Icon, tone } = PRESENTATION[kind]
  return (
    <StatusBadge
      tone={tone}
      loading={kind === 'testing'}
      icon={<Icon aria-hidden="true" className={cn('shrink-0', size === 'sm' ? 'size-3' : 'size-3.5')} />}
      label={label ?? modbusStatusLabel(t, kind)}
      className={cn('max-w-full font-medium', className)}
    />
  )
}
