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
import { Badge } from '@/common/components/ui/badge'
import type { AuditActionCategory, AuditSeverity } from '../../types'

const CATEGORY_STYLE: Record<AuditActionCategory, { icon: ComponentType<{ size?: number }>; className: string }> = {
  TAG_OPERATION: {
    icon: Tag,
    className:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800/60',
  },
  ALARM: {
    icon: Bell,
    className:
      'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-300 dark:border-cyan-800/60',
  },
  AUTH: {
    icon: Shield,
    className:
      'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800/60',
  },
  SCREEN: {
    icon: Monitor,
    className:
      'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800/60',
  },
  USER_ROLE: {
    icon: UserCheck,
    className:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/60',
  },
  SYSTEM: {
    icon: SlidersHorizontal,
    className:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700/80',
  },
}

export function AuditCategoryBadge({ category }: { category: AuditActionCategory }) {
  const { t } = useTranslation()
  const { icon: Icon, className } = CATEGORY_STYLE[category] ?? CATEGORY_STYLE.SYSTEM
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${className}`}
    >
      <Icon size={10} /> {t(`auditLogs.categoryBadges.${category}`)}
    </span>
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
