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
    title: 'Settings',
    section: 'System',
    description: 'Global system configuration, OPC-UA / MQTT defaults, authentication providers, and backup schedules.',
    icon: Settings,
  },
}

export default function PlaceholderPage({ pageKey }: PlaceholderPageProps) {
  const config = PAGE_CONFIG[pageKey] || {
    title: 'Section',
    section: 'Overview',
    description: 'Module under construction.',
    icon: Construction,
  }

  const PageIcon = config.icon

  return (
    <DashboardLayout
      title={config.title}
      eyebrow={`${config.section} > ${config.title}`}
      action={
        <Link
          to="/projects"
          className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-300 bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 rounded-lg transition-colors"
        >
          <ArrowLeft size={16} /> Quay lại Projects
        </Link>
      }
    >
      <div className="flex flex-col items-center justify-center min-h-[460px] p-8 text-center bg-[#0d1627] border border-slate-800 rounded-2xl">
        <div className="w-16 h-16 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center mb-5 shadow-lg shadow-blue-500/5">
          <PageIcon size={32} />
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-blue-950/70 text-blue-400 border border-blue-800/50 mb-3">
          <Construction size={13} />
          <span>Đang phát triển / Under Construction</span>
        </div>
        <h2 className="text-2xl font-bold text-white mb-2">{config.title}</h2>
        <p className="max-w-md text-sm text-slate-400 leading-relaxed mb-6">{config.description}</p>
        <Link
          to="/projects"
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors shadow-lg shadow-blue-600/20"
        >
          Xem danh sách Projects
        </Link>
      </div>
    </DashboardLayout>
  )
}
