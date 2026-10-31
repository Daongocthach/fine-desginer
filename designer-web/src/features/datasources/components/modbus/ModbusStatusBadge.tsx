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
import { Badge } from '@/common/components/ui/badge'
import { Spinner } from '@/common/components/ui/spinner'
import { cn } from '@/utils/cn'
import { modbusStatusLabel } from '../../utils/modbus-messages.utils'
import type { ModbusStatusKind } from '../../utils/modbus.utils'

const PRESENTATION: Record<
  ModbusStatusKind,
  { icon: LucideIcon; variant: 'offline' | 'info' | 'active' | 'warning' | 'destructive' }
> = {
  untested: { icon: CircleDashed, variant: 'offline' },
  testing: { icon: Loader2, variant: 'info' },
  stale: { icon: Clock, variant: 'offline' },
  readOk: { icon: CheckCircle2, variant: 'active' },
  tcpOnly: { icon: Plug, variant: 'warning' },
  exception: { icon: TriangleAlert, variant: 'warning' },
  timeout: { icon: Timer, variant: 'destructive' },
  refused: { icon: Ban, variant: 'destructive' },
  config: { icon: Settings2, variant: 'destructive' },
  error: { icon: XCircle, variant: 'destructive' },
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
  const { icon: Icon, variant } = PRESENTATION[kind]
  return (
    <Badge variant={variant} shape="pill" size={size} className={cn('max-w-full font-medium', className)}>
      {kind === 'testing' ? (
        <Spinner className={cn('shrink-0', size === 'sm' ? 'size-3' : 'size-3.5')} />
      ) : (
        <Icon aria-hidden="true" className={cn('shrink-0', size === 'sm' ? 'size-3' : 'size-3.5')} />
      )}
      <span className="truncate">{label ?? modbusStatusLabel(t, kind)}</span>
    </Badge>
  )
}
