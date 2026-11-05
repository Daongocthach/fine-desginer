import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { cn } from '@/utils/cn'
import { PRIORITY_COLORS } from '../constants/alarm-colors.constants'

export interface AlarmPriorityBadgeProps {
  priority: number
  className?: string
}

/** Tinted badge in the alarm's priority colour (hex + alpha suffix). */
export function AlarmPriorityBadge({ priority, className }: AlarmPriorityBadgeProps) {
  const { t } = useTranslation()
  const color = PRIORITY_COLORS[priority] ?? PRIORITY_COLORS[2]

  return (
    <Badge
      variant="outline"
      className={cn('shrink-0', className)}
      style={{
        color,
        borderColor: `${color}40`,
        backgroundColor: `${color}1a`,
      }}
    >
      {t(`widgets.serverAlarms.priorities.${priority}`, String(priority))}
    </Badge>
  )
}
