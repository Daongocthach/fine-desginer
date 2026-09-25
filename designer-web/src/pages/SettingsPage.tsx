import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Sun,
  Moon,
  Monitor,
  Globe,
  Check,
  LogOut,
  Info,
  ShieldCheck,
  User as UserIcon,
  AtSign,
  Cpu,
  Layers,
  Sparkles,
} from 'lucide-react'
import { useTheme, type Theme } from '../hooks/use-theme'
import { useAuth } from '../features/auth/use-auth'
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '../i18n/config'
import DashboardLayout from '../layouts/DashboardLayout'
import { getRoleLabel } from '@/utils/role-label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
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
import { cn } from '@/lib/utils'

export default function SettingsPage() {
  const { t, i18n } = useTranslation()
  const { theme, setTheme, resolvedTheme } = useTheme()
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const [showLogoutAlert, setShowLogoutAlert] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  // Current active language
  const currentLang = SUPPORTED_LANGUAGES.find((l) => i18n.language?.startsWith(l.code)) || SUPPORTED_LANGUAGES[0]

  const handleLanguageChange = (code: SupportedLanguage) => {
    void i18n.changeLanguage(code)
  }

  const handleConfirmLogout = async () => {
    try {
      setIsLoggingOut(true)
      await logout()
      navigate('/login')
    } catch {
      navigate('/login')
    } finally {
      setIsLoggingOut(false)
      setShowLogoutAlert(false)
    }
  }

  const themeOptions: Array<{
    id: Theme
    title: string
    description: string
    icon: typeof Sun
  }> = [
    {
      id: 'light',
      title: 'Chế độ Sáng',
      description: 'Giao diện nền sáng, tương phản cao phù hợp môi trường nhiều ánh sáng',
      icon: Sun,
    },
    {
      id: 'dark',
      title: 'Chế độ Tối',
      description: 'Giao diện nền tối, giảm mỏi mắt cho kỹ sư vận hành ca đêm',
      icon: Moon,
    },
    {
      id: 'system',
      title: 'Theo Hệ Thống',
      description: 'Tự động đồng bộ giao diện theo cài đặt hiển thị của thiết bị',
      icon: Monitor,
    },
  ]

  return (
    <DashboardLayout
      title={t('common.settings', 'Cài đặt')}
      eyebrow="Hệ thống > Cài đặt"
      breadcrumb="Hệ thống > Cài đặt"
    >
      <div className="mx-auto max-w-5xl space-y-6 pb-12 sm:pb-16">
        {/* 1. GIAO DIỆN (THEME / APPEARANCE) */}
        <Card className="rounded-xl border border-border bg-card">
          <CardHeader className="pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                {resolvedTheme === 'dark' ? <Moon size={18} /> : <Sun size={18} />}
              </div>
              <div>
                <CardTitle className="text-base font-semibold">Giao diện (Theme)</CardTitle>
                <CardDescription className="text-xs">
                  Tùy chỉnh chế độ hiển thị màu sắc cho bảng điều khiển và các công cụ thiết kế
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {themeOptions.map((opt) => {
                const Icon = opt.icon
                const isSelected = theme === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTheme(opt.id)}
                    className={cn(
                      'relative flex flex-col items-start gap-2.5 rounded-lg border p-4 text-left transition-all cursor-pointer outline-none',
                      isSelected
                        ? 'border-primary bg-primary/5 shadow-xs ring-1 ring-primary'
                        : 'border-border bg-background/50 hover:bg-muted/50 hover:border-muted-foreground/30',
                    )}
                  >
                    <div className="flex w-full items-center justify-between">
                      <div
                        className={cn(
                          'flex h-8 w-8 items-center justify-center rounded-md transition-colors',
                          isSelected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                        )}
                      >
                        <Icon size={16} />
                      </div>
                      {isSelected && (
                        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Check size={12} strokeWidth={3} />
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="font-medium text-sm text-foreground">{opt.title}</div>
                      <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{opt.description}</p>
                    </div>
                  </button>
                )
              })}
            </div>
          </CardContent>
        </Card>

        {/* 2. NGÔN NGỮ (LANGUAGE) */}
        <Card className="rounded-xl border border-border bg-card">
          <CardHeader className="pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Globe size={18} />
              </div>
              <div>
                <CardTitle className="text-base font-semibold">Ngôn ngữ (Language)</CardTitle>
                <CardDescription className="text-xs">
                  Chọn ngôn ngữ hiển thị chính trên toàn bộ ứng dụng và bảng điều khiển
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {SUPPORTED_LANGUAGES.map((lang) => {
                const isSelected = currentLang.code === lang.code
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => handleLanguageChange(lang.code)}
                    className={cn(
                      'relative flex items-center justify-between rounded-lg border p-4 text-left transition-all cursor-pointer outline-none',
                      isSelected
                        ? 'border-primary bg-primary/5 shadow-xs ring-1 ring-primary'
                        : 'border-border bg-background/50 hover:bg-muted/50 hover:border-muted-foreground/30',
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          'flex h-8 w-8 items-center justify-center rounded-md font-semibold text-xs transition-colors uppercase',
                          isSelected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                        )}
                      >
                        {lang.code}
                      </div>
                      <div>
                        <div className="font-medium text-sm text-foreground">{lang.label}</div>
                        <span className="text-[11px] text-muted-foreground">
                          {lang.code === 'vi'
                            ? 'Mặc định hệ thống'
                            : lang.code === 'en'
                              ? 'English International'
                              : 'Simplified Chinese'}
                        </span>
                      </div>
                    </div>
                    {isSelected && (
                      <div className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check size={12} strokeWidth={3} />
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
          </CardContent>
        </Card>

        {/* 3. PHIÊN BẢN HỆ THỐNG (SYSTEM & VERSION INFO) */}
        <Card className="rounded-xl border border-border bg-card">
          <CardHeader className="pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Info size={18} />
              </div>
              <div>
                <CardTitle className="text-base font-semibold">Phiên bản hệ thống (System Information)</CardTitle>
                <CardDescription className="text-xs">
                  Thông tin bản dựng phần mềm, engine giám sát và runtime nền tảng
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg border border-border bg-background/50 divide-y divide-border">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 gap-2 text-sm">
                <div className="flex items-center gap-2.5">
                  <Sparkles size={16} className="text-primary shrink-0" />
                  <span className="font-medium text-foreground">Ứng dụng FINE Designer</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="active">v0.1.0 (Production Release)</Badge>
                  <span className="text-xs text-muted-foreground">Build 2026.09</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 gap-2 text-sm">
                <div className="flex items-center gap-2.5">
                  <Cpu size={16} className="text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground">Web SCADA Core Engine</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="info">v1.2.0-Core</Badge>
                  <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Ready & Online</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 gap-2 text-sm">
                <div className="flex items-center gap-2.5">
                  <Layers size={16} className="text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground">Nền tảng công nghệ (Stack)</span>
                </div>
                <span className="text-xs text-muted-foreground">React 19 • Vite • Tailwind CSS • NestJS • Prisma</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 4. TÀI KHOẢN & ĐĂNG XUẤT (ACCOUNT & LOGOUT) */}
        <Card className="rounded-xl border border-border bg-card">
          <CardHeader className="pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <ShieldCheck size={18} />
              </div>
              <div>
                <CardTitle className="text-base font-semibold">
                  Tài khoản & Phiên làm việc (Account & Session)
                </CardTitle>
                <CardDescription className="text-xs">
                  Quản lý phiên đăng nhập hiện tại trên thiết bị trạm vận hành
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg border border-border bg-background/50 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-sm">
                  {user?.displayName ? user.displayName.charAt(0).toUpperCase() : <UserIcon size={18} />}
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-foreground">
                      {user?.displayName || user?.username || 'Người dùng'}
                    </span>
                    <Badge variant="active">{user ? getRoleLabel(t, user.role) : getRoleLabel(t, 'VIEWER')}</Badge>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <AtSign size={12} />
                    <span>{user?.username || 'N/A'}</span>
                    <span className="text-border">•</span>
                    <span>{user?.status === 'ACTIVE' ? 'Đang hoạt động' : 'Tài khoản'}</span>
                  </div>
                </div>
              </div>

              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setShowLogoutAlert(true)}
                className="shrink-0"
              >
                <LogOut size={14} />
                <span>Đăng xuất khỏi thiết bị</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Logout Confirmation Dialog */}
      <AlertDialog open={showLogoutAlert} onOpenChange={setShowLogoutAlert}>
        <AlertDialogContent className="rounded-xl border border-border bg-card sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('auth.logoutModal.title', 'Xác nhận đăng xuất')}</AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-muted-foreground">
              {t(
                'auth.logoutModal.description',
                'Bạn có chắc chắn muốn đăng xuất khỏi hệ thống không? Mọi phiên làm việc chưa lưu có thể bị gián đoạn.',
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isLoggingOut} className="rounded-md">
              {t('auth.logoutModal.cancel', 'Hủy')}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void handleConfirmLogout()
              }}
              disabled={isLoggingOut}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-md"
            >
              {isLoggingOut ? t('common.loading', 'Đang xử lý...') : t('auth.logoutModal.confirm', 'Đăng xuất')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  )
}
