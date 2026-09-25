import { Link } from 'react-router-dom'
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  FileCode,
  Activity,
  ClipboardList,
  Settings,
  ArrowLeft,
  Construction,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import DashboardLayout from '../layouts/DashboardLayout'

interface PlaceholderPageProps {
  pageKey: 'dashboard' | 'users' | 'roles' | 'api-docs' | 'system-health' | 'audit-logs' | 'settings'
}

const PAGE_CONFIG: Record<
  string,
  {
    title: string
    section: string
    description: string
    icon: typeof LayoutDashboard
  }
> = {
  dashboard: {
    title: 'Dashboard',
    section: 'Overview',
    description: 'Real-time telemetry, equipment status, and SCADA production performance metrics.',
    icon: LayoutDashboard,
  },
  users: {
    title: 'Users',
    section: 'Administration',
    description: 'Manage plant operators, automation engineers, and supervisor accounts.',
    icon: Users,
  },
  roles: {
    title: 'Roles & Permissions',
    section: 'Administration',
    description: 'Configure role-based access control (RBAC), HMI screen permissions, and safety overrides.',
    icon: ShieldCheck,
  },
  'api-docs': {
    title: 'API Docs',
    section: 'System',
    description: 'REST and WebSocket API endpoints for PLC tags, alarms, and external MES/ERP integration.',
    icon: FileCode,
  },
  'system-health': {
    title: 'System Health',
    section: 'System',
    description: 'Monitor gateway latency, broker connections, database throughput, and server resource telemetry.',
    icon: Activity,
  },
  'audit-logs': {
    title: 'Audit Logs',
    section: 'System',
    description: 'Immutable operational logs, tag write actions, login events, and alarm acknowledgements.',
    icon: ClipboardList,
  },
  settings: {
    title: 'Cài đặt hệ thống (Settings)',
    section: 'System',
    description:
      'Cấu hình hệ thống, thông số giao thức OPC-UA / MQTT, tài khoản và lịch trình sao lưu đang trong quá trình phát triển.',
    icon: Settings,
  },
}

export default function PlaceholderPage({ pageKey }: PlaceholderPageProps) {
  const config = PAGE_CONFIG[pageKey] || {
    title: 'Tính năng',
    section: 'System',
    description: 'Mô-đun đang trong quá trình phát triển.',
    icon: Construction,
  }

  const PageIcon = config.icon

  return (
    <DashboardLayout
      title={config.title}
      eyebrow={`${config.section} > ${config.title}`}
      breadcrumb={`${config.section} > ${config.title}`}
      action={
        <Button asChild variant="outline" size="sm">
          <Link to="/projects">
            <ArrowLeft size={16} /> Quay lại Projects
          </Link>
        </Button>
      }
    >
      <div className="flex flex-col items-center justify-center min-h-[460px] p-8 text-center bg-card border border-border rounded-xl shadow-xs">
        <div className="w-16 h-16 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center mb-5 shadow-sm">
          <PageIcon size={32} />
        </div>
        <Badge variant="info" className="gap-1.5 py-1 px-3 mb-3">
          <Construction size={13} />
          <span>Tính năng đang phát triển / Under Construction</span>
        </Badge>
        <h2 className="text-2xl font-bold text-foreground mb-2">{config.title}</h2>
        <p className="max-w-md text-sm text-muted-foreground leading-relaxed mb-6">{config.description}</p>
        <Button asChild size="default">
          <Link to="/projects">Xem danh sách Projects</Link>
        </Button>
      </div>
    </DashboardLayout>
  )
}
