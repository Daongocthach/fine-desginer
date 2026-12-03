import { Activity, BarChart3, Bell, Box, Clock3, Factory, Gauge, Settings, TriangleAlert, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { iconNames } from 'lucide-react/dynamic'

export const icons: Record<string, LucideIcon> = {
  activity: Activity,
  chart: BarChart3,
  bell: Bell,
  box: Box,
  clock: Clock3,
  factory: Factory,
  gauge: Gauge,
  settings: Settings,
  alert: TriangleAlert,
  energy: Zap,
}

export const iconNameSet = new Set<string>(iconNames)
