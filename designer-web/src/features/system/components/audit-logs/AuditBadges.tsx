import type { ComponentType } from 'react'
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Info,
  Monitor,
  Shield,
  SlidersHorizontal,
  Tag,
  UserCheck,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge, type BadgeProps } from '@/common/components/ui/badge'
import { cn } from '@/utils/cn'
import type { AuditActionCategory, AuditSeverity } from '../../types'

type BadgeVariant = NonNullable<BadgeProps['variant']>

/** Category tints map to status tokens; AUTH and SCREEN share the primary tint (no separate indigo/purple token). */
const PRIMARY_TINT = 'border-primary/25 bg-primary/10 text-primary dark:border-primary/30 dark:bg-primary/15'

const CATEGORY_STYLE: Record<
  AuditActionCategory,
  { icon: ComponentType<{ size?: number }>; variant: BadgeVariant; className?: string }
> = {
  TAG_OPERATION: { icon: Tag, variant: 'warning' },
  ALARM: { icon: Bell, variant: 'info' },
  AUTH: { icon: Shield, variant: 'outline', className: PRIMARY_TINT },
  SCREEN: { icon: Monitor, variant: 'outline', className: PRIMARY_TINT },
  USER_ROLE: { icon: UserCheck, variant: 'active' },
  SYSTEM: { icon: SlidersHorizontal, variant: 'secondary' },
}

export function AuditCategoryBadge({ category }: { category: AuditActionCategory }) {
  const { t } = useTranslation()
  const { icon: Icon, variant, className } = CATEGORY_STYLE[category] ?? CATEGORY_STYLE.SYSTEM
  return (
    <Badge variant={variant} size="sm" className={cn('gap-1 rounded-md px-2 py-0.5 font-semibold', className)}>
      <Icon size={10} /> {t(`auditLogs.categoryBadges.${category}`)}
    </Badge>
  )
}

const SEVERITY_BADGE = {
  CRITICAL: { variant: 'destructive', icon: AlertOctagon },
  WARNING: { variant: 'warning', icon: AlertTriangle },
  SUCCESS: { variant: 'active', icon: CheckCircle2 },
  INFO: { variant: 'info', icon: Info },
} as const

export function AuditSeverityBadge({ severity }: { severity: AuditSeverity }) {
  const { variant, icon: Icon } = SEVERITY_BADGE[severity] ?? SEVERITY_BADGE.INFO
  return (
    <Badge variant={variant}>
      <Icon size={11} /> {severity}
    </Badge>
  )
}
