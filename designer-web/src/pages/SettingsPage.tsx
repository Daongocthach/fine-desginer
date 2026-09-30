import { useId, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ChevronRight,
  CodeXml,
  FileText,
  Globe,
  Info,
  LifeBuoy,
  Link2,
  LogOut,
  MessageCircleMore,
  MonitorSmartphone,
  Moon,
  ShieldCheck,
  User as UserIcon,
  type LucideIcon,
} from 'lucide-react'
import { version as appVersion } from '../../package.json'
import { useAuth } from '../features/auth/use-auth'
import { useTheme } from '../hooks/use-theme'
import { SUPPORTED_LANGUAGES } from '../i18n/config'
import DashboardLayout from '../layouts/DashboardLayout'
import { ROUTES } from '@/constants/routes'
import { cn } from '@/lib/utils'
import { getRoleLabel } from '@/utils/role-label'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/sonner'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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

type RowTone = 'default' | 'warning' | 'destructive'

/** Các mục hiện chỉ dựng giao diện; bấm vào sẽ thông báo tính năng đang phát triển. */
type PlaceholderKey =
  'developerMode' | 'connectionUrls' | 'helpCenter' | 'feedback' | 'terms' | 'privacy' | 'deviceInfo'

interface PlaceholderItem {
  key: PlaceholderKey
  icon: LucideIcon
  tone?: RowTone
}

const SUPPORT_ITEMS: PlaceholderItem[] = [
  { key: 'helpCenter', icon: LifeBuoy },
  { key: 'feedback', icon: MessageCircleMore, tone: 'warning' },
  { key: 'terms', icon: FileText },
  { key: 'privacy', icon: ShieldCheck },
  { key: 'deviceInfo', icon: MonitorSmartphone },
]

const ICON_TONE_CLASS: Record<RowTone, string> = {
  default: 'text-foreground/70',
  warning: 'text-amber-500',
  destructive: 'text-destructive',
}

const ROW_CLASS = 'flex min-h-16 w-full min-w-0 items-center gap-3.5 px-4 py-3 text-left sm:px-5'

/** Ghi đè kích thước/bo góc mặc định của Button để hiển thị như một dòng danh sách full-width. */
const INTERACTIVE_ROW_CLASS = cn(
  ROW_CLASS,
  'h-auto justify-start whitespace-normal rounded-none font-normal transition-colors active:scale-100 focus-visible:ring-inset focus-visible:ring-offset-0',
)

export default function SettingsPage() {
  const { t, i18n } = useTranslation()
  const { resolvedTheme, setTheme } = useTheme()
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const darkModeId = useId()
  const [languageMenuOpen, setLanguageMenuOpen] = useState(false)
  const languagePointerTypeRef = useRef('')
  const [showLogoutAlert, setShowLogoutAlert] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  const currentLanguage =
    SUPPORTED_LANGUAGES.find((lang) => i18n.language?.startsWith(lang.code)) ?? SUPPORTED_LANGUAGES[0]
  const displayName = user?.displayName || user?.username || ''
  const initials = getInitials(displayName)
  const accountMeta = [user?.username, user ? getRoleLabel(t, user.role) : ''].filter(Boolean).join(' · ')

  const showUnderConstruction = (key: PlaceholderKey) => {
    toast.info(t(`settings.${key}.title`), { description: t('common.underConstruction') })
  }

  const confirmLogout = async () => {
    try {
      setIsLoggingOut(true)
      await logout()
      navigate(ROUTES.login)
    } catch {
      navigate(ROUTES.login)
    } finally {
      setIsLoggingOut(false)
      setShowLogoutAlert(false)
    }
  }

  const renderPlaceholderRow = ({ key, icon, tone }: PlaceholderItem) => (
    <li key={key}>
      <Button
        type="button"
        variant="ghost"
        className={INTERACTIVE_ROW_CLASS}
        onClick={() => showUnderConstruction(key)}
      >
        <RowContent
          icon={icon}
          tone={tone}
          title={t(`settings.${key}.title`)}
          description={t(`settings.${key}.description`)}
          trailing={<RowChevron />}
        />
      </Button>
    </li>
  )

  return (
    <DashboardLayout title={t('settings.title')} breadcrumb={t('settings.breadcrumb')}>
      {/* Mobile/tablet: 1 cột. Desktop (xl): hồ sơ trải ngang, "Tiện ích" + "Đăng xuất" bên trái, "Hỗ trợ" bên phải. */}
      <div className="grid w-full max-w-2xl gap-5 sm:gap-6 xl:max-w-5xl xl:grid-cols-2 xl:grid-rows-[auto_auto_1fr] xl:items-start">
        <Card className="min-w-0 overflow-hidden xl:col-span-2 xl:row-start-1">
          <Button asChild variant="ghost" className={cn(INTERACTIVE_ROW_CLASS, 'gap-4 p-4 sm:p-5')}>
            <Link to={ROUTES.profile}>
              <span
                aria-hidden="true"
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-bold tracking-wide text-primary-foreground shadow-sm"
              >
                {initials || <UserIcon size={24} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-lg font-bold text-foreground">{displayName || '—'}</span>
                {accountMeta && (
                  <span className="mt-0.5 block truncate text-sm text-muted-foreground">{accountMeta}</span>
                )}
              </span>
              <span className="sr-only">{t('settings.viewProfile')}</span>
              <RowChevron />
            </Link>
          </Button>
        </Card>

        <SettingsSection title={t('settings.utilities')} className="xl:col-start-1 xl:row-start-2">
          <li>
            <label
              htmlFor={darkModeId}
              className={cn(ROW_CLASS, 'cursor-pointer select-none transition-colors hover:bg-accent')}
            >
              <RowContent
                icon={Moon}
                title={t('settings.darkMode.title')}
                titleId={`${darkModeId}-title`}
                trailing={
                  <Switch
                    id={darkModeId}
                    aria-labelledby={`${darkModeId}-title`}
                    checked={resolvedTheme === 'dark'}
                    onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
                  />
                }
              />
            </label>
          </li>
          {renderPlaceholderRow({ key: 'developerMode', icon: CodeXml })}
          <li>
            <DropdownMenu open={languageMenuOpen} onOpenChange={setLanguageMenuOpen}>
              <DropdownMenuTrigger
                asChild
                onPointerDown={(event) => {
                  // Radix mở menu ngay khi pointerdown, nên vuốt cuộn trang trên màn hình cảm ứng
                  // sẽ bật menu ngoài ý muốn. Với touch/pen, chỉ mở khi người dùng thực sự chạm (click).
                  languagePointerTypeRef.current = event.pointerType
                  if (event.pointerType !== 'mouse') event.preventDefault()
                }}
                onClick={() => {
                  if (languagePointerTypeRef.current && languagePointerTypeRef.current !== 'mouse') {
                    setLanguageMenuOpen(true)
                  }
                  languagePointerTypeRef.current = ''
                }}
              >
                <Button type="button" variant="ghost" className={INTERACTIVE_ROW_CLASS}>
                  <RowContent
                    icon={Globe}
                    title={t('settings.language.title')}
                    description={currentLanguage.label}
                    trailing={<RowChevron />}
                  />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel>{t('common.selectLanguage')}</DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={currentLanguage.code}
                  onValueChange={(code) => void i18n.changeLanguage(code)}
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <DropdownMenuRadioItem key={lang.code} value={lang.code} className="py-2 text-sm">
                      {lang.label}
                      <DropdownMenuShortcut className="uppercase">{lang.code}</DropdownMenuShortcut>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
          {renderPlaceholderRow({ key: 'connectionUrls', icon: Link2 })}
        </SettingsSection>

        <SettingsSection title={t('settings.support')} className="xl:col-start-2 xl:row-span-2 xl:row-start-2">
          {SUPPORT_ITEMS.map(renderPlaceholderRow)}
          <li className={ROW_CLASS}>
            <RowContent
              icon={Info}
              title={t('settings.version.title')}
              description={t('settings.version.description')}
              trailing={
                <span className="shrink-0 text-sm font-medium tabular-nums text-muted-foreground">{appVersion}</span>
              }
            />
          </li>
        </SettingsSection>

        <Card className="min-w-0 overflow-hidden xl:col-start-1 xl:row-start-3">
          <Button
            type="button"
            variant="ghost"
            className={cn(INTERACTIVE_ROW_CLASS, 'hover:bg-destructive/5')}
            onClick={() => setShowLogoutAlert(true)}
          >
            <RowContent
              icon={LogOut}
              tone="destructive"
              title={t('settings.logout.title')}
              description={t('settings.logout.description')}
            />
          </Button>
        </Card>
      </div>

      <AlertDialog open={showLogoutAlert} onOpenChange={setShowLogoutAlert}>
        <AlertDialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
          <AlertDialogHeader>
            <div className="mb-1 flex items-center gap-2.5">
              <span className="flex shrink-0 items-center justify-center rounded-md bg-destructive/10 p-2 text-destructive">
                <LogOut size={20} aria-hidden="true" />
              </span>
              <AlertDialogTitle>{t('auth.logoutModal.title')}</AlertDialogTitle>
            </div>
            <AlertDialogDescription>{t('auth.logoutModal.description')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isLoggingOut}>{t('auth.logoutModal.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={isLoggingOut}
              onClick={(event) => {
                event.preventDefault()
                void confirmLogout()
              }}
              className="border-destructive/20 bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isLoggingOut ? t('common.loading') : t('auth.logoutModal.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  )
}

function SettingsSection({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  const headingId = useId()

  return (
    <section aria-labelledby={headingId} className={cn('min-w-0', className)}>
      <h2 id={headingId} className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h2>
      <Card className="overflow-hidden">
        <ul role="list" className="divide-y divide-border">
          {children}
        </ul>
      </Card>
    </section>
  )
}

interface RowContentProps {
  icon: LucideIcon
  title: string
  description?: string
  trailing?: ReactNode
  tone?: RowTone
  titleId?: string
}

function RowContent({ icon: Icon, title, description, trailing, tone = 'default', titleId }: RowContentProps) {
  return (
    <>
      <Icon aria-hidden="true" size={20} className={cn('shrink-0', ICON_TONE_CLASS[tone])} />
      <span className="min-w-0 flex-1">
        <span
          id={titleId}
          className={cn(
            'block text-sm font-medium leading-5',
            tone === 'destructive' ? 'text-destructive' : 'text-foreground',
          )}
        >
          {title}
        </span>
        {description && <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">{description}</span>}
      </span>
      {trailing}
    </>
  )
}

function RowChevron() {
  return <ChevronRight aria-hidden="true" size={18} className="shrink-0 text-muted-foreground" />
}

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}
