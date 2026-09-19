import { useState } from 'react'
import {
  Factory,
  Cpu,
  Database,
  ShieldCheck,
  Bell,
  HardDrive,
  Save,
  RotateCcw,
  Download,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Mail,
  Sun,
  Moon,
  Monitor,
} from 'lucide-react'
import { useTheme } from '../hooks/use-theme'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import DashboardLayout from '../layouts/DashboardLayout'
import { storage } from '../utils/storage'

export interface SystemSettings {
  // 1. General & Plant
  siteName: string
  siteCode: string
  timezone: string
  ntpServer: string
  dateTimeFormat: string
  emergencyHotline: string
  // 2. Protocols & SCADA
  defaultScanRateMs: number
  deadbandPercent: number
  opcTimeoutMs: number
  mqttKeepaliveSec: number
  mqttQos: number
  maxReconnectAttempts: number
  enableModbusRtuFallback: boolean
  // 3. Storage & Historian
  rawRetentionDays: number
  downsampleResolution: string
  diskQuotaWarningPercent: number
  autoMaintenanceEnabled: boolean
  autoVacuumFrequency: string
  // 4. Security & Control Room
  idleLockMinutes: number
  requireWriteConfirmation: boolean
  maxConcurrentSessions: number
  enforceStrongPassword: boolean
  // 5. Alarms & Notifications
  soundAlarmEnabled: boolean
  alarmReminderIntervalMin: number
  smtpEnabled: boolean
  smtpHost: string
  smtpPort: number
  smtpUser: string
  notificationEmail: string
  webhookUrl: string
  // 6. Backup & Maintenance
  autoBackupEnabled: boolean
  backupScheduleTime: string
  backupRetentionCopies: number
}

const SETTINGS_STORAGE_KEY = 'fine_designer_system_settings'

const DEFAULT_SETTINGS: SystemSettings = {
  siteName: 'Nhà máy Bia & Nước giải khát FINE - Phân xưởng Nấu & Lên men',
  siteCode: 'PLANT-HN-01',
  timezone: 'Asia/Ho_Chi_Minh',
  ntpServer: 'pool.ntp.org',
  dateTimeFormat: 'YYYY-MM-DD HH:mm:ss',
  emergencyHotline: '024.3888.9999',
  defaultScanRateMs: 1000,
  deadbandPercent: 0.5,
  opcTimeoutMs: 5000,
  mqttKeepaliveSec: 60,
  mqttQos: 1,
  maxReconnectAttempts: 5,
  enableModbusRtuFallback: false,
  rawRetentionDays: 90,
  downsampleResolution: '1_MINUTE',
  diskQuotaWarningPercent: 85,
  autoMaintenanceEnabled: true,
  autoVacuumFrequency: 'WEEKLY',
  idleLockMinutes: 15,
  requireWriteConfirmation: true,
  maxConcurrentSessions: 2,
  enforceStrongPassword: true,
  soundAlarmEnabled: true,
  alarmReminderIntervalMin: 5,
  smtpEnabled: true,
  smtpHost: 'smtp.factory.fine.vn',
  smtpPort: 587,
  smtpUser: 'scada-alerts@fine.vn',
  notificationEmail: 'lead-engineer@fine.vn, oncall-operator@fine.vn',
  webhookUrl: 'https://webhook.fine.vn/api/v1/scada-alerts',
  autoBackupEnabled: true,
  backupScheduleTime: '02:00',
  backupRetentionCopies: 14,
}

type TabKey = 'general' | 'protocols' | 'storage' | 'security' | 'alarms' | 'backup'

const TABS: Array<{ id: TabKey; label: string; icon: typeof Factory; description: string }> = [
  { id: 'general', label: 'Nhà máy & Hệ thống', icon: Factory, description: 'Thông tin trạm, múi giờ và thời gian' },
  { id: 'protocols', label: 'Giao thức & SCADA', icon: Cpu, description: 'Tần số quét, OPC UA và MQTT' },
  { id: 'storage', label: 'Lưu trữ & Historian', icon: Database, description: 'Lưu giữ dữ liệu và nén mẫu' },
  {
    id: 'security',
    label: 'Bảo mật & Trạm vận hành',
    icon: ShieldCheck,
    description: 'Khóa màn hình và kiểm soát ghi tag',
  },
  { id: 'alarms', label: 'Chuông báo & Cảnh báo', icon: Bell, description: 'Còi báo, SMTP email và Webhook' },
  { id: 'backup', label: 'Sao lưu & Bảo trì', icon: HardDrive, description: 'Lịch sao lưu và tình trạng hệ thống' },
]

export default function SettingsPage() {
  const { theme: currentTheme, setTheme } = useTheme()
  const [activeTab, setActiveTab] = useState<TabKey>('general')
  const [settings, setSettings] = useState<SystemSettings>(() => {
    const raw = storage.get(SETTINGS_STORAGE_KEY)
    if (raw) {
      try {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
      } catch {
        return DEFAULT_SETTINGS
      }
    }
    return DEFAULT_SETTINGS
  })

  const [saving, setSaving] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [backupTriggering, setBackupTriggering] = useState(false)
  const [testEmailSending, setTestEmailSending] = useState(false)
  const [showResetDialog, setShowResetDialog] = useState(false)

  const updateSetting = <K extends keyof SystemSettings>(key: K, value: SystemSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }))
  }

  const handleSave = () => {
    setSaving(true)
    setStatusMessage(null)
    setErrorMessage(null)
    setTimeout(() => {
      try {
        storage.set(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
        setStatusMessage('Đã lưu và áp dụng toàn bộ cấu hình hệ thống thành công.')
      } catch {
        setErrorMessage('Không thể lưu cấu hình vào bộ nhớ cục bộ.')
      } finally {
        setSaving(false)
      }
    }, 400)
  }

  const handleConfirmResetDefaults = () => {
    setSettings(DEFAULT_SETTINGS)
    storage.set(SETTINGS_STORAGE_KEY, JSON.stringify(DEFAULT_SETTINGS))
    setStatusMessage('Đã khôi phục cài đặt về cấu hình mặc định ban đầu.')
    setShowResetDialog(false)
  }

  const handleExportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(settings, null, 2))
    const downloadAnchor = document.createElement('a')
    downloadAnchor.setAttribute('href', dataStr)
    downloadAnchor.setAttribute('download', `fine-designer-settings-${new Date().toISOString().slice(0, 10)}.json`)
    document.body.appendChild(downloadAnchor)
    downloadAnchor.click()
    downloadAnchor.remove()
  }

  const handleTriggerBackup = () => {
    setBackupTriggering(true)
    setTimeout(() => {
      setBackupTriggering(false)
      setStatusMessage(
        'Đã tạo bản sao lưu snapshot cơ sở dữ liệu và cấu hình thành công (File: backup_snapshot_latest.tar.gz).',
      )
    }, 1200)
  }

  const handleTestSmtp = () => {
    setTestEmailSending(true)
    setTimeout(() => {
      setTestEmailSending(false)
      setStatusMessage(
        `Đã gửi thành công email thử nghiệm đến ${settings.notificationEmail.split(',')[0].trim() || 'email quản trị viên'}.`,
      )
    }, 1000)
  }

  return (
    <DashboardLayout
      title="Cài đặt hệ thống"
      breadcrumb="System > Settings"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowResetDialog(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs md:text-sm font-medium text-foreground bg-secondary hover:bg-secondary/80 border border-border rounded-lg transition-colors"
          >
            <RotateCcw size={15} />
            <span>Mặc định</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs md:text-sm font-medium text-foreground bg-secondary hover:bg-secondary/80 border border-border rounded-lg transition-colors"
          >
            <Download size={15} />
            <span>Xuất JSON</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs md:text-sm font-medium text-white bg-primary hover:bg-primary/90 disabled:opacity-50 rounded-lg transition-colors shadow-sm"
          >
            {saving ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
            <span>{saving ? 'Đang lưu...' : 'Lưu cấu hình'}</span>
          </button>
        </div>
      }
    >
      {/* Feedback Banners */}
      {statusMessage && (
        <div className="mb-6 flex items-center justify-between gap-3 p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-700 dark:text-emerald-300 text-sm">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 size={18} className="text-emerald-500 shrink-0" />
            <span>{statusMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-emerald-600 dark:text-emerald-400 hover:opacity-80 text-xs px-2 py-1 rounded"
          >
            Đóng
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="mb-6 flex items-center gap-2.5 p-3.5 bg-destructive/10 border border-destructive/30 rounded-xl text-destructive text-sm">
          <AlertTriangle size={18} className="text-destructive shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Main Settings Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Tabs Column */}
        <aside className="lg:col-span-4 bg-card border border-border rounded-2xl p-2.5 space-y-1">
          <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Danh mục cấu hình
          </div>
          {TABS.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-start gap-3 p-3 rounded-xl text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-primary/15 border border-primary/40 text-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted border border-transparent'
                }`}
              >
                <div
                  className={`p-2 rounded-lg shrink-0 ${
                    isActive ? 'bg-primary text-primary-foreground shadow-md shadow-primary/20' : 'bg-muted text-muted-foreground'
                  }`}
                >
                  <Icon size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-sm font-semibold leading-snug ${isActive ? 'text-primary' : 'text-foreground'}`}
                  >
                    {tab.label}
                  </div>
                  <div className="text-xs text-muted-foreground truncate mt-0.5">{tab.description}</div>
                </div>
              </button>
            )
          })}
        </aside>

        {/* Right Content Panel */}
        <section className="lg:col-span-8 bg-card border border-border rounded-2xl p-6 md:p-7">
          {/* TAB 1: General & Plant */}
          {activeTab === 'general' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                  <Factory size={20} className="text-primary" />
                  <span>Thông tin nhà máy & Hệ thống chung</span>
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Cấu hình định danh vị trí trạm HMI/SCADA, máy chủ giờ chuẩn và quy cách hiển thị dữ liệu thời gian.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Tên nhà máy / Phân xưởng SCADA
                  </label>
                  <input
                    type="text"
                    value={settings.siteName}
                    onChange={(e) => updateSetting('siteName', e.target.value)}
                    className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Mã định danh trạm (Site Code)
                  </label>
                  <input
                    type="text"
                    value={settings.siteCode}
                    onChange={(e) => updateSetting('siteCode', e.target.value)}
                    className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none font-mono transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Hotline ứng cứu sự cố nhà xưởng
                  </label>
                  <input
                    type="text"
                    value={settings.emergencyHotline}
                    onChange={(e) => updateSetting('emergencyHotline', e.target.value)}
                    className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Múi giờ hệ thống (Timezone)
                  </label>
                  <select
                    value={settings.timezone}
                    onChange={(e) => updateSetting('timezone', e.target.value)}
                    className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors"
                  >
                    <option value="Asia/Ho_Chi_Minh">Asia/Ho_Chi_Minh (UTC+07:00)</option>
                    <option value="Asia/Bangkok">Asia/Bangkok (UTC+07:00)</option>
                    <option value="Asia/Singapore">Asia/Singapore (UTC+08:00)</option>
                    <option value="UTC">UTC (Universal Time)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Máy chủ đồng bộ giờ NTP
                  </label>
                  <input
                    type="text"
                    value={settings.ntpServer}
                    onChange={(e) => updateSetting('ntpServer', e.target.value)}
                    className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none font-mono transition-colors"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Định dạng thời gian hiển thị trên đồ thị & sự kiện
                  </label>
                  <select
                    value={settings.dateTimeFormat}
                    onChange={(e) => updateSetting('dateTimeFormat', e.target.value)}
                    className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors"
                  >
                    <option value="YYYY-MM-DD HH:mm:ss">YYYY-MM-DD HH:mm:ss (2026-09-18 20:55:00)</option>
                    <option value="DD/MM/YYYY HH:mm:ss">DD/MM/YYYY HH:mm:ss (18/09/2026 20:55:00)</option>
                    <option value="HH:mm:ss.SSS DD-MM-YYYY">HH:mm:ss.SSS DD-MM-YYYY (Có mili giây)</option>
                  </select>
                </div>

                <div className="md:col-span-2 pt-4 border-t border-border">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                    Chế độ giao diện (Theme)
                  </label>
                  <div className="grid grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() => setTheme('light')}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs md:text-sm font-medium transition cursor-pointer ${
                        currentTheme === 'light'
                          ? 'border-primary bg-primary/10 text-primary font-semibold'
                          : 'border-border bg-card text-foreground hover:bg-muted'
                      }`}
                    >
                      <Sun size={16} />
                      <span>Giao diện sáng</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTheme('dark')}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs md:text-sm font-medium transition cursor-pointer ${
                        currentTheme === 'dark'
                          ? 'border-primary bg-primary/10 text-primary font-semibold'
                          : 'border-border bg-card text-foreground hover:bg-muted'
                      }`}
                    >
                      <Moon size={16} />
                      <span>Giao diện tối</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTheme('system')}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs md:text-sm font-medium transition cursor-pointer ${
                        currentTheme === 'system'
                          ? 'border-primary bg-primary/10 text-primary font-semibold'
                          : 'border-border bg-card text-foreground hover:bg-muted'
                      }`}
                    >
                      <Monitor size={16} />
                      <span>Theo hệ thống</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1.5">
                    Tùy chọn hiển thị sáng / tối cho toàn bộ màn hình điều hành, bảng giám sát và các công cụ trong hệ
                    thống.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Protocols & SCADA */}
          {activeTab === 'protocols' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                  <Cpu size={20} className="text-primary" />
                  <span>Giao thức kết nối & Truyền thông SCADA</span>
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Điều chỉnh chu kỳ lấy mẫu từ Gateway, tham số giao tiếp OPC UA và MQTT Broker.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Tần số quét dữ liệu mặc định (Default Scan Rate)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={100}
                      step={100}
                      value={settings.defaultScanRateMs}
                      onChange={(e) => updateSetting('defaultScanRateMs', Number(e.target.value))}
                      className="w-full bg-background border border-input rounded-lg pl-3.5 pr-12 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors font-mono"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-medium">
                      ms
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Chu kỳ quét mẫu cho các tag mới tạo (khuyến nghị: 500ms - 2000ms).
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Vùng chết chống nhiễu tín hiệu (Deadband)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.1}
                      value={settings.deadbandPercent}
                      onChange={(e) => updateSetting('deadbandPercent', Number(e.target.value))}
                      className="w-full bg-background border border-input rounded-lg pl-3.5 pr-12 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors font-mono"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-medium">
                      %
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Bỏ qua biến thiên analog nhỏ hơn ngưỡng này để giảm tải đường truyền.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Timeout kết nối OPC UA Gateway
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={1000}
                      step={500}
                      value={settings.opcTimeoutMs}
                      onChange={(e) => updateSetting('opcTimeoutMs', Number(e.target.value))}
                      className="w-full bg-background border border-input rounded-lg pl-3.5 pr-12 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors font-mono"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-medium">
                      ms
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    MQTT Keep-Alive Interval
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={10}
                      max={300}
                      value={settings.mqttKeepaliveSec}
                      onChange={(e) => updateSetting('mqttKeepaliveSec', Number(e.target.value))}
                      className="w-full bg-background border border-input rounded-lg pl-3.5 pr-12 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors font-mono"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-medium">
                      giây
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Chất lượng dịch vụ MQTT (QoS)
                  </label>
                  <select
                    value={settings.mqttQos}
                    onChange={(e) => updateSetting('mqttQos', Number(e.target.value))}
                    className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors"
                  >
                    <option value={0}>QoS 0 - At most once (Truyền nhanh nhất, có thể mất gói)</option>
                    <option value={1}>QoS 1 - At least once (Khuyến nghị cho SCADA Telemetry)</option>
                    <option value={2}>QoS 2 - Exactly once (Đảm bảo chính xác tuyệt đối)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Số lần thử lại kết nối tối đa (Max Retries)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={settings.maxReconnectAttempts}
                    onChange={(e) => updateSetting('maxReconnectAttempts', Number(e.target.value))}
                    className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-border">
                <ToggleRow
                  title="Chế độ dự phòng Modbus RTU / TCP Fallback"
                  description="Tự động kích hoạt kênh giao tiếp Modbus phụ khi trạm OPC UA chính gặp sự cố timeout liên tiếp."
                  checked={settings.enableModbusRtuFallback}
                  onChange={(checked) => updateSetting('enableModbusRtuFallback', checked)}
                />
              </div>
            </div>
          )}

          {/* TAB 3: Storage & Historian */}
          {activeTab === 'storage' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                  <Database size={20} className="text-primary" />
                  <span>Lưu trữ dữ liệu & Historian</span>
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Chính sách lưu giữ dữ liệu cảm biến, nén mẫu chuỗi thời gian và bảo trì cơ sở dữ liệu.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Thời gian lưu giữ dữ liệu thô (Raw Retention)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={7}
                      max={365}
                      value={settings.rawRetentionDays}
                      onChange={(e) => updateSetting('rawRetentionDays', Number(e.target.value))}
                      className="w-full bg-background border border-input rounded-lg pl-3.5 pr-16 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors font-mono"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-medium">
                      ngày
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Dữ liệu telemetry từng giây sẽ được giữ nguyên vẹn trong khoảng thời gian này.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Độ phân giải nén dữ liệu lịch sử (Downsampling)
                  </label>
                  <select
                    value={settings.downsampleResolution}
                    onChange={(e) => updateSetting('downsampleResolution', e.target.value)}
                    className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors"
                  >
                    <option value="30_SECONDS">30 giây / mẫu (Độ chi tiết cao)</option>
                    <option value="1_MINUTE">1 phút / mẫu (Chuẩn khuyến nghị)</option>
                    <option value="5_MINUTES">5 phút / mẫu (Tiết kiệm ổ cứng)</option>
                    <option value="1_HOUR">1 giờ / mẫu (Lưu trữ dài hạn)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Ngưỡng cảnh báo đầy ổ đĩa (Disk Quota)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={50}
                      max={95}
                      value={settings.diskQuotaWarningPercent}
                      onChange={(e) => updateSetting('diskQuotaWarningPercent', Number(e.target.value))}
                      className="w-full bg-background border border-input rounded-lg pl-3.5 pr-12 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors font-mono"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-medium">
                      %
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Tần suất tự động tối ưu hóa CSDL (Auto-Vacuum)
                  </label>
                  <select
                    value={settings.autoVacuumFrequency}
                    onChange={(e) => updateSetting('autoVacuumFrequency', e.target.value)}
                    className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors"
                  >
                    <option value="DAILY">Hàng ngày lúc 03:00 AM</option>
                    <option value="WEEKLY">Hàng tuần vào Chủ nhật</option>
                    <option value="MONTHLY">Hàng tháng</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-border">
                <ToggleRow
                  title="Tự động dọn dẹp các phân vùng dữ liệu cũ (Auto Partition Pruning)"
                  description="Tự động xóa các bảng phân vùng dữ liệu cảm biến vượt quá thời hạn quy định để tránh tràn dung lượng máy chủ."
                  checked={settings.autoMaintenanceEnabled}
                  onChange={(checked) => updateSetting('autoMaintenanceEnabled', checked)}
                />
              </div>
            </div>
          )}

          {/* TAB 4: Security & Control Room */}
          {activeTab === 'security' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                  <ShieldCheck size={20} className="text-primary" />
                  <span>Bảo mật & Trạm vận hành (Control Room)</span>
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Kiểm soát an toàn thao tác điều khiển thiết bị thực địa và phiên đăng nhập máy trạm.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Thời gian tự khóa màn hình khi không thao tác
                  </label>
                  <select
                    value={settings.idleLockMinutes}
                    onChange={(e) => updateSetting('idleLockMinutes', Number(e.target.value))}
                    className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors"
                  >
                    <option value={5}>5 phút (Bảo mật cao)</option>
                    <option value={15}>15 phút (Chuẩn phòng điều hành)</option>
                    <option value={30}>30 phút</option>
                    <option value={60}>60 phút</option>
                    <option value={0}>Không bao giờ khóa</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Giới hạn số phiên đăng nhập đồng thời / tài khoản
                  </label>
                  <select
                    value={settings.maxConcurrentSessions}
                    onChange={(e) => updateSetting('maxConcurrentSessions', Number(e.target.value))}
                    className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors"
                  >
                    <option value={1}>1 phiên (Đăng nhập mới sẽ hủy phiên cũ)</option>
                    <option value={2}>2 phiên (1 Máy trạm + 1 Máy bảng)</option>
                    <option value={5}>5 phiên</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-border space-y-4">
                <ToggleRow
                  title="Yêu cầu xác nhận 2 bước khi ghi đè Tag PLC (Write Confirmation)"
                  description="Hiển thị hộp thoại cảnh báo xác nhận giá trị cũ/mới trước khi gửi lệnh điều khiển xuống động cơ, van hoặc biến tần."
                  checked={settings.requireWriteConfirmation}
                  onChange={(checked) => updateSetting('requireWriteConfirmation', checked)}
                />

                <ToggleRow
                  title="Bắt buộc quy tắc mật khẩu mạnh cho Kỹ sư & Vận hành viên"
                  description="Yêu cầu mật khẩu tối thiểu 8 ký tự, bao gồm chữ hoa, chữ thường, số và ký tự đặc biệt theo tiêu chuẩn IEC 62443."
                  checked={settings.enforceStrongPassword}
                  onChange={(checked) => updateSetting('enforceStrongPassword', checked)}
                />
              </div>
            </div>
          )}

          {/* TAB 5: Alarms & Notifications */}
          {activeTab === 'alarms' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                  <Bell size={20} className="text-primary" />
                  <span>Chuông báo & Kênh thông báo khẩn</span>
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Thiết lập còi âm thanh cảnh báo trên màn hình HMI và kết nối gửi email/webhook sự cố.
                </p>
              </div>

              <div className="space-y-4 pt-2">
                <ToggleRow
                  title="Kích hoạt âm thanh còi báo động trên trình duyệt (Audio Siren)"
                  description="Phát âm thanh cảnh báo ngắt quãng khi xuất hiện sự cố mức CRITICAL hoặc cảnh báo an toàn thiết bị chưa được xác nhận."
                  checked={settings.soundAlarmEnabled}
                  onChange={(checked) => updateSetting('soundAlarmEnabled', checked)}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                      Chu kỳ nhắc lại cảnh báo chưa xác nhận (Acknowledge Reminder)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={settings.alarmReminderIntervalMin}
                        onChange={(e) => updateSetting('alarmReminderIntervalMin', Number(e.target.value))}
                        className="w-full bg-background border border-input rounded-lg pl-3.5 pr-16 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors font-mono"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-medium">
                        phút
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                      Webhook cảnh báo tức thời (Telegram / Teams / Slack)
                    </label>
                    <input
                      type="url"
                      value={settings.webhookUrl}
                      onChange={(e) => updateSetting('webhookUrl', e.target.value)}
                      placeholder="https://webhook.your-domain.com/..."
                      className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-border space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">Cấu hình máy chủ Email (SMTP)</h3>
                      <p className="text-xs text-muted-foreground">
                        Dùng để gửi thông báo biến cố kỹ thuật tới kỹ sư trưởng và đội bảo trì.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleTestSmtp}
                      disabled={testEmailSending || !settings.smtpEnabled}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-primary hover:text-primary-foreground bg-primary/10 hover:bg-primary border border-primary/30 rounded-lg transition-colors disabled:opacity-40"
                    >
                      {testEmailSending ? <RefreshCw size={13} className="animate-spin" /> : <Mail size={13} />}
                      <span>{testEmailSending ? 'Đang gửi test...' : 'Gửi thử Email'}</span>
                    </button>
                  </div>

                  <ToggleRow
                    title="Kích hoạt dịch vụ gửi Email thông báo"
                    description="Cho phép hệ thống chuyển tiếp danh sách cảnh báo qua giao thức SMTP."
                    checked={settings.smtpEnabled}
                    onChange={(checked) => updateSetting('smtpEnabled', checked)}
                  />

                  {settings.smtpEnabled && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                          Máy chủ SMTP Host
                        </label>
                        <input
                          type="text"
                          value={settings.smtpHost}
                          onChange={(e) => updateSetting('smtpHost', e.target.value)}
                          className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                          Cổng Port
                        </label>
                        <input
                          type="number"
                          value={settings.smtpPort}
                          onChange={(e) => updateSetting('smtpPort', Number(e.target.value))}
                          className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors font-mono"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                          Danh sách email nhận thông báo (phân cách bằng dấu phẩy)
                        </label>
                        <input
                          type="text"
                          value={settings.notificationEmail}
                          onChange={(e) => updateSetting('notificationEmail', e.target.value)}
                          className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: Backup & Maintenance */}
          {activeTab === 'backup' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                  <HardDrive size={20} className="text-primary" />
                  <span>Sao lưu dữ liệu & Bảo trì hệ thống</span>
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Quản lý lịch tạo bản sao lưu toàn bộ cấu hình màn hình, thẻ tag và cơ sở dữ liệu.
                </p>
              </div>

              <div className="space-y-4 pt-2">
                <ToggleRow
                  title="Lịch tự động sao lưu cấu hình hàng ngày (Scheduled Backup)"
                  description="Hệ thống sẽ tạo snapshot nén của toàn bộ cấu hình dự án, sơ đồ thiết kế HMI và dữ liệu lịch sử vào lúc sáng sớm."
                  checked={settings.autoBackupEnabled}
                  onChange={(checked) => updateSetting('autoBackupEnabled', checked)}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                      Thời gian chạy sao lưu định kỳ
                    </label>
                    <input
                      type="time"
                      value={settings.backupScheduleTime}
                      onChange={(e) => updateSetting('backupScheduleTime', e.target.value)}
                      className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                      Số lượng bản sao lưu duy trì (Rolling Backups)
                    </label>
                    <input
                      type="number"
                      min={3}
                      max={60}
                      value={settings.backupRetentionCopies}
                      onChange={(e) => updateSetting('backupRetentionCopies', Number(e.target.value))}
                      className="w-full bg-background border border-input rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors font-mono"
                    />
                  </div>
                </div>

                <div className="p-4 bg-muted/40 border border-border rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-foreground">
                      Tạo bản sao lưu ngay lập tức (Manual Snapshot)
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      Khởi tạo ngay lập tức một gói sao lưu gồm Schema, Screens, Widgets và Gateway configuration.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleTriggerBackup}
                    disabled={backupTriggering}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-primary hover:bg-primary/90 disabled:opacity-50 rounded-lg transition-colors shrink-0"
                  >
                    {backupTriggering ? <RefreshCw size={14} className="animate-spin" /> : <HardDrive size={14} />}
                    <span>{backupTriggering ? 'Đang tạo sao lưu...' : 'Tạo bản sao lưu ngay'}</span>
                  </button>
                </div>

                <div className="pt-4 border-t border-border">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                    Thông tin phiên bản hạ tầng & Runtime
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 bg-muted/40 border border-border rounded-lg">
                      <span className="text-muted-foreground block">Ứng dụng Web</span>
                      <strong className="text-foreground font-mono">FINE Designer v2.4.0</strong>
                    </div>
                    <div className="p-3 bg-muted/40 border border-border rounded-lg">
                      <span className="text-muted-foreground block">Gateway Core Engine</span>
                      <strong className="text-foreground font-mono">v1.8.2-release</strong>
                    </div>
                    <div className="p-3 bg-muted/40 border border-border rounded-lg">
                      <span className="text-muted-foreground block">Database</span>
                      <strong className="text-foreground font-mono">PostgreSQL 16</strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Reset Settings Confirmation Alert Dialog */}
      <AlertDialog open={showResetDialog} onOpenChange={setShowResetDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive">Khôi phục cài đặt mặc định?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn có chắc chắn muốn khôi phục tất cả cài đặt về giá trị mặc định của nhà sản xuất? Toàn bộ các tùy chỉnh
              hiện tại trên hệ thống sẽ bị xóa và đưa về cấu hình ban đầu.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy bỏ</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmResetDefaults}
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
            >
              Khôi phục mặc định
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  )
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string
  description: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-foreground">{title}</div>
        <div className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-background ${
          checked ? 'bg-primary' : 'bg-muted-foreground/30'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  )
}
