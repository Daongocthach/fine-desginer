import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  Cloud,
  CloudOff,
  Eye,
  LoaderCircle,
  MonitorPlay,
  Moon,
  Play,
  Radio,
  Square,
  Sun,
  Upload,
  User as UserIcon,
  Users,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import FineLogo from '@/components/common/FineLogo'
import LanguageSwitcher from '@/components/common/LanguageSwitcher'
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/hooks/use-theme'
import { useAuth } from '@/features/auth/use-auth'
import type { ProjectPresenceUser } from '@/api/project-presence.api'
import { getOwnerInitials } from '@/features/projects/project-defaults'
import { cn } from '@/lib/utils'

interface DesignerHeaderProps {
  projectName?: string
  screenName?: string
  zoom?: number
  onZoomChange?: (zoom: number) => void
  screenId?: string
  projectId?: string
  publishedAt?: string | null
  saveState?: 'idle' | 'dirty' | 'saving' | 'saved' | 'error' | string
  simulatorEnabled?: boolean
  simulatorStatus?: 'idle' | 'loading' | 'connected' | 'error'
  onToggleSimulator?: () => void
  projectStatus?: 'STOPPED' | 'RUNNING'
  projectStatusPending?: boolean
  canControlProject?: boolean
  onToggleProject?: () => void
  canPublish?: boolean
  publishPending?: boolean
  publishDisabled?: boolean
  onPublish?: () => void
  onlineUsers?: ProjectPresenceUser[]
}

export default function DesignerHeader({
  projectName,
  screenName = 'Untitled screen',
  screenId,
  projectId,
  publishedAt,
  saveState = 'idle',
  simulatorEnabled = false,
  simulatorStatus = 'idle',
  onToggleSimulator,
  projectStatus,
  projectStatusPending = false,
  canControlProject = false,
  onToggleProject,
  canPublish = false,
  publishPending = false,
  publishDisabled = false,
  onPublish,
  onlineUsers = [],
}: DesignerHeaderProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { resolvedTheme, toggleTheme } = useTheme()
  const { user } = useAuth()
  const [projectStatusDialogOpen, setProjectStatusDialogOpen] = useState(false)
  const [publishDialogOpen, setPublishDialogOpen] = useState(false)
  const isDarkMode = resolvedTheme === 'dark'
  const isAutosaving = saveState === 'dirty' || saveState === 'saving'
  const saveStatusLabel =
    saveState === 'error'
      ? t('designerHeader.saveFailed')
      : isAutosaving
        ? t('designerHeader.saving')
        : t('designerHeader.saved')
  const SaveStatusIcon = saveState === 'saved' || saveState === 'idle' ? Cloud : CloudOff

  const userInitials = user?.displayName
    ? getOwnerInitials(user.displayName)
    : user?.username
      ? user.username.slice(0, 2).toUpperCase()
      : 'FA'

  return (
    <header className="z-30 flex h-[calc(3.5rem+env(safe-area-inset-top,0px))] shrink-0 select-none items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 pt-[env(safe-area-inset-top,0px)] text-slate-800 shadow-xs dark:border-slate-800/90 dark:bg-[#080e1a] dark:text-slate-100">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <Link to="/projects" aria-label={t('designerHeader.backToProjects')}>
            <ArrowLeft size={16} />
          </Link>
        </Button>
        <FineLogo size={23} />
        <div className="min-w-0 border-l border-slate-200 pl-3 dark:border-slate-700">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{projectName}</p>
          <p className="truncate text-[10px] text-slate-500">{screenName}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {/* 1. Stop / Start Project */}
        {onToggleProject && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={projectStatusPending || !canControlProject}
            onClick={() => setProjectStatusDialogOpen(true)}
            className={`h-8 w-8 rounded-full transition-colors ${
              projectStatus === 'RUNNING'
                ? 'border border-rose-200/90 bg-rose-50/90 text-rose-600 shadow-[0_0_10px_rgba(244,63,94,0.18)] hover:bg-rose-100 hover:text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-400'
                : 'border border-emerald-200/90 bg-emerald-50/90 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-400'
            }`}
            title={
              !canControlProject
                ? t('designerHeader.adminRequired')
                : projectStatus === 'RUNNING'
                  ? t('designerHeader.stopProject')
                  : t('designerHeader.startProject')
            }
            aria-label={
              projectStatus === 'RUNNING' ? t('designerHeader.stopProject') : t('designerHeader.startProject')
            }
          >
            {projectStatusPending ? (
              <LoaderCircle size={14} className="animate-spin" />
            ) : projectStatus === 'RUNNING' ? (
              <Square size={12} fill="currentColor" className="rounded-[2px]" />
            ) : (
              <Play size={12} fill="currentColor" className="ml-0.5" />
            )}
          </Button>
        )}

        {/* Divider 1 */}
        {onToggleProject && <div className="h-4 w-[1px] bg-slate-200/90 dark:bg-slate-700/80" aria-hidden="true" />}

        {/* 2. Xuất bản */}
        {onPublish && (
          <Button
            type="button"
            variant="ghost"
            disabled={!canPublish || publishPending || publishDisabled}
            onClick={() => setPublishDialogOpen(true)}
            className="h-8 gap-1.5 rounded-full bg-slate-100/90 px-3 text-xs font-medium text-slate-700 hover:bg-slate-200/80 hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700/80 dark:hover:text-white transition-colors disabled:opacity-50"
            title={
              !canPublish
                ? 'Bạn không có quyền xuất bản'
                : publishDisabled
                  ? 'Đợi thiết kế lưu xong trước khi xuất bản'
                  : 'Xuất bản phiên bản mới'
            }
          >
            {publishPending ? (
              <LoaderCircle size={14} className="animate-spin" />
            ) : (
              <Upload size={14} className="text-slate-600 dark:text-slate-300" />
            )}
            <span>Xuất bản</span>
          </Button>
        )}

        {/* Divider 2 */}
        {onPublish && <div className="h-4 w-[1px] bg-slate-200/90 dark:bg-slate-700/80" aria-hidden="true" />}

        {/* 3. Runtime */}
        {projectId &&
          (publishedAt ? (
            <Button
              asChild
              type="button"
              variant="ghost"
              className="h-8 gap-1.5 rounded-full border border-blue-200/90 bg-blue-50/90 px-3 text-xs font-semibold text-blue-600 hover:bg-blue-100/90 hover:text-blue-700 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-400 dark:hover:bg-blue-900/60 transition-colors"
            >
              <Link
                to={`/runtime/${projectId}`}
                target="_blank"
                rel="noreferrer"
                title="Xem bản đã xuất bản"
                aria-label="Xem bản đã xuất bản"
              >
                <MonitorPlay size={15} />
                <span>Runtime</span>
              </Link>
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              disabled
              className="h-8 gap-1.5 rounded-full border border-blue-200/50 bg-blue-50/40 px-3 text-xs font-semibold text-blue-400 opacity-60 cursor-not-allowed dark:border-blue-900/40 dark:bg-blue-950/30 dark:text-blue-500"
              title="Cần xuất bản trước khi mở Runtime"
            >
              <MonitorPlay size={15} />
              <span>Runtime</span>
            </Button>
          ))}

        {/* 4. User Avatar (Adjacent to Runtime, no divider in between per design) */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-gradient-to-br from-[#7928ca] via-[#8b5cf6] to-[#2563eb] text-[11px] font-bold text-white shadow-xs outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-primary/40 select-none"
              aria-label={user?.displayName || 'User profile'}
              title={user?.displayName || 'User profile'}
            >
              <span>{userInitials}</span>
              <span
                className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0c1424]"
                aria-hidden="true"
              />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64 p-2">
            <div className="flex items-center gap-2.5 px-2 py-1.5">
              <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7928ca] via-[#8b5cf6] to-[#2563eb] text-xs font-bold text-white shadow-xs">
                {userInitials}
                <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0c1424]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-foreground">{user?.displayName || 'Fine Admin'}</p>
                <p className="truncate text-[11px] text-muted-foreground">@{user?.username || 'admin'}</p>
              </div>
            </div>

            {onlineUsers.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  <span className="flex items-center gap-1.5">
                    <Users size={12} className="text-emerald-500" />
                    {t('designerHeader.onlineNow')}
                  </span>
                  <Badge variant="outline" className="h-4 px-1 text-[9px]">
                    {onlineUsers.length}
                  </Badge>
                </div>
                <div className="max-h-40 space-y-0.5 overflow-y-auto">
                  {onlineUsers.map((person) => {
                    const name = person.displayName || person.username
                    const initials = getOwnerInitials(name)
                    return (
                      <div
                        key={person.presenceId}
                        className="flex items-center gap-2 rounded-md px-2 py-1 text-xs hover:bg-muted"
                      >
                        <span className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[9px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                          {initials}
                          <span className="absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-emerald-500 ring-1 ring-white dark:ring-[#0c1424]" />
                        </span>
                        <span className="truncate text-foreground">{name}</span>
                      </div>
                    )
                  })}
                </div>
              </>
            )}

            {canControlProject && onToggleProject && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => setProjectStatusDialogOpen(true)}
                  disabled={projectStatusPending}
                  className="flex items-center justify-between px-2 py-1.5 text-xs cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    {projectStatus === 'RUNNING' ? (
                      <Square size={13} className="text-rose-500" fill="currentColor" />
                    ) : (
                      <Play size={13} className="text-emerald-500" fill="currentColor" />
                    )}
                    <span>Trạng thái dự án</span>
                  </span>
                  <Badge
                    variant={projectStatus === 'RUNNING' ? 'default' : 'secondary'}
                    className="h-5 px-1.5 text-[10px]"
                  >
                    {projectStatus === 'RUNNING' ? 'Đang chạy' : 'Đã dừng'}
                  </Badge>
                </DropdownMenuItem>
              </>
            )}

            <DropdownMenuSeparator />
            <DropdownMenuItem asChild className="px-2 py-1.5 text-xs cursor-pointer">
              <Link to="/projects" className="flex items-center gap-2">
                <ArrowLeft size={13} />
                <span>Danh sách dự án</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="px-2 py-1.5 text-xs cursor-pointer">
              <Link to="/profile" className="flex items-center gap-2">
                <UserIcon size={13} />
                <span>Hồ sơ cá nhân</span>
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Divider 3 */}
        <div className="h-4 w-[1px] bg-slate-200/90 dark:bg-slate-700/80" aria-hidden="true" />

        {/* 5. Language Switcher */}
        <LanguageSwitcher variant="pill" />

        {/* 6. Theme Toggle */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          className="h-8 w-8 rounded-full bg-slate-100/90 p-0 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700/80 dark:hover:text-white transition-colors"
          title={isDarkMode ? t('common.themeLight') : t('common.themeDark')}
          aria-label={isDarkMode ? t('common.themeLight') : t('common.themeDark')}
        >
          {isDarkMode ? <Sun size={15} /> : <Moon size={15} />}
        </Button>

        {/* Divider 4 */}
        <div className="h-4 w-[1px] bg-slate-200/90 dark:bg-slate-700/80" aria-hidden="true" />

        {/* 7. Simulation Mode Toggle */}
        {onToggleSimulator && (
          <Button
            type="button"
            variant="ghost"
            onClick={onToggleSimulator}
            className={cn(
              'h-8 gap-1.5 rounded-full px-3 text-xs font-medium transition-colors',
              simulatorEnabled
                ? 'bg-primary/10 text-primary border border-primary/25 hover:bg-primary/15'
                : 'bg-slate-100/90 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700/80 dark:hover:text-white',
            )}
            title={simulatorEnabled ? t('designerHeader.simulatorOff') : t('designerHeader.simulatorOn')}
            aria-label={simulatorEnabled ? t('designerHeader.simulatorOff') : t('designerHeader.simulatorOn')}
            aria-pressed={simulatorEnabled}
          >
            <Radio
              size={14}
              className={simulatorEnabled && simulatorStatus === 'loading' ? 'animate-pulse text-primary' : ''}
            />
            <span>Mô phỏng</span>
          </Button>
        )}

        {/* 8. Preview */}
        <Button
          type="button"
          variant="ghost"
          onClick={() => navigate(`/preview/${screenId ?? 'demo-screen'}`)}
          className="h-8 gap-1.5 rounded-full bg-slate-100/90 px-3 text-xs font-medium text-slate-700 hover:bg-slate-200/80 hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700/80 dark:hover:text-white transition-colors"
          title={t('designerHeader.preview')}
          aria-label={t('designerHeader.preview')}
        >
          <Eye size={15} />
          <span>Xem trước</span>
        </Button>

        {/* Divider 5 */}
        <div className="h-4 w-[1px] bg-slate-200/90 dark:bg-slate-700/80" aria-hidden="true" />

        {/* 9. Save Status / Publication Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={cn(
                'relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                saveState === 'error'
                  ? 'border border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-400'
                  : isAutosaving
                    ? 'border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-400'
                    : 'border border-emerald-200/90 bg-emerald-50/80 text-emerald-600 hover:bg-emerald-100/80 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-400',
              )}
              title={saveStatusLabel}
              aria-label={saveStatusLabel}
            >
              {isAutosaving ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : saveState === 'error' ? (
                <CloudOff size={16} />
              ) : (
                <Cloud size={16} strokeWidth={2} />
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 p-1.5">
            <div className="flex items-center gap-2 px-2.5 py-1.5 text-xs">
              <SaveStatusIcon
                size={14}
                className={
                  saveState === 'error'
                    ? 'text-rose-500'
                    : isAutosaving
                      ? 'animate-spin text-amber-500'
                      : 'text-emerald-500'
                }
              />
              <span className="font-medium text-slate-700 dark:text-slate-300">{saveStatusLabel}</span>
            </div>
            {(canPublish || (publishedAt && projectId)) && <DropdownMenuSeparator />}
            {canPublish && onPublish && (
              <DropdownMenuItem
                onClick={() => setPublishDialogOpen(true)}
                disabled={publishPending || publishDisabled}
                className="flex items-center gap-2 px-2.5 py-1.5 text-xs cursor-pointer"
              >
                <Upload size={14} />
                <span>Xuất bản phiên bản mới</span>
              </DropdownMenuItem>
            )}
            {publishedAt && projectId && (
              <DropdownMenuItem asChild className="flex items-center gap-2 px-2.5 py-1.5 text-xs cursor-pointer">
                <Link to={`/runtime/${projectId}`} target="_blank" rel="noreferrer">
                  <MonitorPlay size={14} />
                  <span>Mở Runtime</span>
                </Link>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <AlertDialog open={projectStatusDialogOpen} onOpenChange={setProjectStatusDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {projectStatus === 'RUNNING' ? t('designerHeader.stopProject') : t('designerHeader.startProject')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {projectStatus === 'RUNNING'
                ? 'Bạn có chắc muốn dừng dự án? Dữ liệu runtime sẽ ngừng cập nhật.'
                : 'Bạn có chắc muốn chạy dự án? Chế độ mô phỏng sẽ được tắt.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              disabled={projectStatusPending}
              onClick={(event) => {
                event.preventDefault()
                onToggleProject?.()
                setProjectStatusDialogOpen(false)
              }}
              className={projectStatus === 'RUNNING' ? 'bg-destructive text-destructive-foreground' : undefined}
            >
              {projectStatus === 'RUNNING' ? t('designerHeader.stopProject') : t('designerHeader.startProject')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={publishDialogOpen} onOpenChange={setPublishDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xuất bản phiên bản mới</AlertDialogTitle>
            <AlertDialogDescription>
              Trạng thái project đã lưu hiện tại sẽ được chụp thành phiên bản runtime mới. Các chỉnh sửa tiếp theo sẽ
              không ảnh hưởng phiên bản này.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              disabled={publishPending}
              onClick={(event) => {
                event.preventDefault()
                onPublish?.()
                setPublishDialogOpen(false)
              }}
            >
              {publishPending ? 'Đang xuất bản…' : 'Xuất bản'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </header>
  )
}
