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
import { Button } from '@/components/ui/button'
import { useTheme } from '@/hooks/use-theme'
import type { ProjectPresenceUser } from '@/api/project-presence.api'
import DesignerPresenceAvatarGroup from './DesignerPresenceAvatarGroup'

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
        <DesignerPresenceAvatarGroup users={onlineUsers} />
        <LanguageSwitcher />

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          className="h-8 w-8 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          title={isDarkMode ? t('common.themeLight') : t('common.themeDark')}
          aria-label={isDarkMode ? t('common.themeLight') : t('common.themeDark')}
        >
          {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
        </Button>

        {projectStatus && onToggleProject && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={projectStatusPending || !canControlProject}
            onClick={() => setProjectStatusDialogOpen(true)}
            className={`h-9 w-9 rounded-full shadow-sm ${
              projectStatus === 'RUNNING'
                ? 'border border-rose-300 bg-rose-50 text-rose-600 hover:bg-rose-100 hover:text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-400'
                : 'bg-primary text-white hover:bg-primary/90 hover:text-white'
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
              <LoaderCircle size={16} className="animate-spin" />
            ) : projectStatus === 'RUNNING' ? (
              <Square size={14} fill="currentColor" />
            ) : (
              <Play size={16} fill="currentColor" />
            )}
          </Button>
        )}

        <div className="flex items-center gap-1">
          {onToggleSimulator && (
            <Button
              type="button"
              variant="ghost"
              onClick={onToggleSimulator}
              className={`h-8 gap-1.5 px-2.5 text-xs ${
                simulatorEnabled
                  ? 'bg-primary text-white shadow-xs hover:bg-primary/90 hover:text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
              title={simulatorEnabled ? t('designerHeader.simulatorOff') : t('designerHeader.simulatorOn')}
              aria-label={simulatorEnabled ? t('designerHeader.simulatorOff') : t('designerHeader.simulatorOn')}
              aria-pressed={simulatorEnabled}
            >
              <Radio size={14} className={simulatorEnabled && simulatorStatus === 'loading' ? 'animate-pulse' : ''} />
              <span>Mô phỏng</span>
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            onClick={() => navigate(`/preview/${screenId ?? 'demo-screen'}`)}
            className="h-8 gap-1.5 px-2.5 text-xs text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            title={t('designerHeader.preview')}
            aria-label={t('designerHeader.preview')}
          >
            <Eye size={14} />
            <span>Xem trước</span>
          </Button>

          {canPublish && onPublish ? (
            <Button
              type="button"
              variant="ghost"
              disabled={publishPending || publishDisabled}
              onClick={() => setPublishDialogOpen(true)}
              className="h-8 gap-1.5 px-2.5 text-xs text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              title={publishDisabled ? 'Đợi thiết kế lưu xong trước khi xuất bản' : 'Xuất bản phiên bản mới'}
            >
              {publishPending ? <LoaderCircle size={14} className="animate-spin" /> : <Upload size={14} />}
              <span>Xuất bản</span>
            </Button>
          ) : null}

          {publishedAt && projectId ? (
            <Button
              asChild
              type="button"
              variant="ghost"
              className="h-8 gap-1.5 px-2.5 text-xs text-blue-600 hover:bg-blue-50 hover:text-blue-700 dark:text-blue-400 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
            >
              <Link
                to={`/runtime/${projectId}`}
                target="_blank"
                rel="noreferrer"
                title="Xem bản đã xuất bản"
                aria-label="Xem bản đã xuất bản"
              >
                <MonitorPlay size={14} />
                <span>Runtime</span>
              </Link>
            </Button>
          ) : null}
        </div>

        <span
          className={`inline-flex h-8 w-6 items-center justify-center ${
            SaveStatusIcon === Cloud ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
          }`}
          role="status"
          aria-live="polite"
          aria-label={saveStatusLabel}
          title={saveStatusLabel}
        >
          <SaveStatusIcon size={16} />
        </span>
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
