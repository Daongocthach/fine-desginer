import { useState } from 'react'
import { paths, ROUTES } from '@/constants/routes'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  Check,
  Cloud,
  CloudOff,
  Eye,
  Globe,
  GripVertical,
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
import { FineLogo } from '@/common/components/FineLogo'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Avatar, AvatarFallback, AvatarGroup } from '@/common/components/ui/avatar'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { selectResolvedTheme, useThemeStore } from '@/providers/theme'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import type { ProjectPresenceUser } from '@/features/designer/types'
import { getAvatarColor, getInitials } from '@/utils/avatar.utils'
import { otherOnlineUsers } from '../utils/presence-client.utils'
import { SUPPORTED_LANGUAGES } from '@/i18n/config'
import { cn } from '@/utils/cn'
import { useSimulatorStatus } from '../hooks/useSimulatorValues'
import { ListTree } from 'lucide-react'
import { TagUsagesDialog } from './TagUsagesDialog'

/** Collaborator avatars shown in the header stack before the +N chip. */
const MAX_STACKED_COLLABORATORS = 3

interface DesignerHeaderProps {
  projectName?: string
  screenName?: string
  screenId?: string
  projectId?: string
  publishedAt?: string | null
  /** `conflict`: the screen was saved elsewhere and this copy can no longer be saved. */
  saveState?: 'idle' | 'dirty' | 'saving' | 'saved' | 'error' | 'conflict' | string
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
  /** Saves pending edits before the preview opens. */
  onBeforePreview?: () => Promise<unknown> | void
}

export function DesignerHeader({
  onBeforePreview,
  projectName,
  screenName,
  screenId,
  projectId,
  publishedAt,
  saveState = 'idle',
  simulatorEnabled = false,
  simulatorStatus: simulatorStatusProp,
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
  const { i18n, t } = useTranslation()
  // Inside the designer the status comes from DesignerSimulatorProvider.
  const contextSimulatorStatus = useSimulatorStatus()
  const simulatorStatus = simulatorStatusProp ?? contextSimulatorStatus
  const currentLang = SUPPORTED_LANGUAGES.find((l) => i18n.language?.startsWith(l.code)) || SUPPORTED_LANGUAGES[0]
  const navigate = useNavigate()
  const resolvedTheme = useThemeStore(selectResolvedTheme)
  const toggleTheme = useThemeStore((state) => state.toggleTheme)
  const user = useAuthStore(selectCurrentUser)
  const [projectStatusDialogOpen, setProjectStatusDialogOpen] = useState(false)
  const [publishDialogOpen, setPublishDialogOpen] = useState(false)
  const [tagUsagesOpen, setTagUsagesOpen] = useState(false)
  const isDarkMode = resolvedTheme === 'dark'
  const isAutosaving = saveState === 'dirty' || saveState === 'saving'
  const saveFailed = saveState === 'error' || saveState === 'conflict'
  const saveStatusLabel =
    saveState === 'conflict'
      ? t('designerHeader.saveConflict')
      : saveState === 'error'
        ? t('designerHeader.saveFailed')
        : isAutosaving
          ? t('designerHeader.saving')
          : t('designerHeader.saved')
  const SaveStatusIcon = saveState === 'saved' || saveState === 'idle' ? Cloud : CloudOff

  const userInitials = user?.displayName
    ? getInitials(user.displayName)
    : user?.username
      ? user.username.slice(0, 2).toUpperCase()
      : 'FA'
  // Collaborators stack behind the signed-in user's avatar, one per user.
  const collaborators = otherOnlineUsers(onlineUsers, user?.id).map((person) => {
    const name = person.displayName || person.username
    const initials = getInitials(name)
    return { ...person, name, initials, avatarStyle: getAvatarColor(initials) }
  })
  const visibleCollaborators = collaborators.slice(0, MAX_STACKED_COLLABORATORS)
  const hiddenCollaborators = collaborators.length - visibleCollaborators.length
  const onlineCount = collaborators.length + 1

  return (
    <header className="z-30 flex h-[calc(3.5rem+env(safe-area-inset-top,0px))] shrink-0 select-none items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 pt-[env(safe-area-inset-top,0px)] text-slate-800 shadow-xs dark:border-slate-800/90 dark:bg-[#080e1a] dark:text-slate-100">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <Link to={ROUTES.projects} aria-label={t('designerHeader.backToProjects')}>
            <ArrowLeft size={16} />
          </Link>
        </Button>
        <FineLogo size={23} />
        <div className="min-w-0 border-l border-slate-200 pl-3 dark:border-slate-700">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{projectName}</p>
          <p className="truncate text-[10px] text-slate-500">{screenName ?? t('designerHeader.untitledScreen')}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        {/* Tag cross-reference */}
        {projectId && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setTagUsagesOpen(true)}
              className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              title={t('designer.tagUsages.open')}
              aria-label={t('designer.tagUsages.open')}
            >
              <ListTree size={16} />
            </Button>
            {tagUsagesOpen && (
              <TagUsagesDialog
                open={tagUsagesOpen}
                onOpenChange={setTagUsagesOpen}
                projectId={projectId}
                screenId={screenId}
              />
            )}
          </>
        )}
        {/* Simulation */}
        {onToggleSimulator && (
          <div className="flex items-center">
            <Button
              type="button"
              variant={simulatorEnabled ? 'default' : 'outline'}
              size="sm"
              onClick={onToggleSimulator}
              className={cn(
                'h-7 gap-1.5 rounded-full px-2 text-[10.5px] font-medium transition-all shadow-none',
                simulatorEnabled
                  ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-500 hover:border-emerald-500 dark:bg-emerald-600 dark:hover:bg-emerald-500'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-[#0c1424] dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white',
              )}
              title={simulatorEnabled ? t('designerHeader.simulatorOff') : t('designerHeader.simulatorOn')}
              aria-label={simulatorEnabled ? t('designerHeader.simulatorOff') : t('designerHeader.simulatorOn')}
              aria-pressed={simulatorEnabled}
            >
              <Radio
                size={12}
                className={cn(
                  simulatorEnabled && simulatorStatus === 'loading' && 'animate-pulse',
                  simulatorEnabled ? 'text-white' : 'text-slate-400 dark:text-slate-500',
                )}
              />
              <span className="text-sm leading-none">{t('designerHeader.simulator')}</span>
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  simulatorStatus === 'error'
                    ? 'bg-rose-400'
                    : simulatorEnabled && simulatorStatus === 'connected'
                      ? 'bg-emerald-200'
                      : simulatorEnabled
                        ? 'bg-emerald-300'
                        : 'bg-slate-300 dark:bg-slate-600',
                )}
              />
            </Button>
          </div>
        )}

        {/* 1. Cloud Save Status / Publication Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={cn(
                'relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                saveFailed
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
              ) : saveFailed ? (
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
                  saveFailed ? 'text-rose-500' : isAutosaving ? 'animate-spin text-amber-500' : 'text-emerald-500'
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
                <span>{t('designerHeader.publish')}</span>
              </DropdownMenuItem>
            )}
            {publishedAt && projectId && (
              <DropdownMenuItem asChild className="flex items-center gap-2 px-2.5 py-1.5 text-xs cursor-pointer">
                <Link to={paths.runtime(projectId ?? '')} target="_blank" rel="noreferrer">
                  <MonitorPlay size={14} />
                  <span>{t('designerHeader.runtime')}</span>
                </Link>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Divider */}
        <div className="h-4 w-[1px] bg-slate-200/90 dark:bg-slate-700/80" aria-hidden="true" />

        {/* 2. User Avatar */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className="h-9 shrink-0 gap-0 rounded-full p-0.5 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-primary/40 dark:hover:bg-slate-800"
              aria-label={
                collaborators.length > 0
                  ? t('designerHeader.onlineUsers', { count: onlineCount })
                  : user?.displayName || t('common.profile')
              }
              title={collaborators.length > 0 ? collaborators.map((person) => person.name).join(', ') : undefined}
            >
              <AvatarGroup aria-hidden="true">
                <Avatar
                  data-slot="avatar"
                  className="z-20 overflow-visible ring-2 ring-white dark:ring-[#080e1a]"
                  title={user?.displayName || user?.username}
                >
                  <AvatarFallback className="bg-gradient-to-br from-[#7928ca] via-[#8b5cf6] to-[#2563eb] text-[11px] font-bold text-white">
                    {userInitials}
                  </AvatarFallback>
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0c1424]" />
                </Avatar>
                {visibleCollaborators.map((person, index) => (
                  <Avatar
                    key={person.id}
                    data-slot="avatar"
                    title={person.name}
                    style={{ zIndex: 10 - index }}
                    className="ring-2 ring-white dark:ring-[#080e1a]"
                  >
                    <AvatarFallback
                      className={`text-[11px] font-semibold ${person.avatarStyle.bg} ${person.avatarStyle.text}`}
                    >
                      {person.initials}
                    </AvatarFallback>
                  </Avatar>
                ))}
                {hiddenCollaborators > 0 && (
                  <Avatar data-slot="avatar" className="z-0 ring-2 ring-white dark:ring-[#080e1a]">
                    <AvatarFallback className="bg-slate-100 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      +{hiddenCollaborators}
                    </AvatarFallback>
                  </Avatar>
                )}
              </AvatarGroup>
            </Button>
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

            {collaborators.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  <span className="flex items-center gap-1.5">
                    <Users size={12} className="text-emerald-500" />
                    {t('designerHeader.onlineNow')}
                  </span>
                  <Badge variant="outline" className="h-4 px-1 text-[9px]">
                    {onlineCount}
                  </Badge>
                </div>
                <div className="max-h-40 space-y-0.5 overflow-y-auto">
                  {collaborators.map((person) => {
                    const { name, initials } = person
                    return (
                      <div
                        key={person.id}
                        className="flex items-center gap-2 rounded-md px-2 py-1 text-xs hover:bg-muted"
                      >
                        <span
                          className={`relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold ${person.avatarStyle.bg} ${person.avatarStyle.text}`}
                        >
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

            <DropdownMenuSeparator />
            <DropdownMenuItem asChild className="px-2 py-1.5 text-xs cursor-pointer">
              <Link to={ROUTES.projects} className="flex items-center gap-2">
                <ArrowLeft size={13} />
                <span>{t('designerHeader.projectList')}</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="px-2 py-1.5 text-xs cursor-pointer">
              <Link to="/profile" className="flex items-center gap-2">
                <UserIcon size={13} />
                <span>{t('common.profile')}</span>
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Divider */}
        <div className="h-4 w-[1px] bg-slate-200/90 dark:bg-slate-700/80" aria-hidden="true" />

        {/* 3. GripVertical Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-full bg-slate-100/90 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700/80 dark:hover:text-white transition-colors"
              title={t('designerHeader.optionsMenu')}
              aria-label={t('designerHeader.optionsMenu')}
            >
              <GripVertical size={16} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 p-1.5">
            {/* Play / Stop */}
            {canControlProject && onToggleProject && (
              <DropdownMenuItem
                onClick={() => setProjectStatusDialogOpen(true)}
                disabled={projectStatusPending}
                className="flex items-center justify-between px-2.5 py-2 text-xs cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  {projectStatus === 'RUNNING' ? (
                    <Square size={13} className="text-rose-500" fill="currentColor" />
                  ) : (
                    <Play size={13} className="text-emerald-500" fill="currentColor" />
                  )}
                  <span>
                    {projectStatus === 'RUNNING' ? t('designerHeader.stopProject') : t('designerHeader.startProject')}
                  </span>
                </span>
                <Badge
                  variant={projectStatus === 'RUNNING' ? 'destructive' : 'secondary'}
                  className="h-5 px-1.5 text-[10px]"
                >
                  {projectStatus === 'RUNNING' ? t('projects.status.running') : t('projects.status.stopped')}
                </Badge>
              </DropdownMenuItem>
            )}

            {/* Runtime */}
            {projectId && (
              <DropdownMenuItem
                asChild={Boolean(publishedAt)}
                disabled={!publishedAt}
                className="flex items-center justify-between px-2.5 py-2 text-xs cursor-pointer"
              >
                {publishedAt ? (
                  <Link
                    to={paths.runtime(projectId ?? '')}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between w-full"
                  >
                    <span className="flex items-center gap-2">
                      <MonitorPlay size={14} className="text-blue-500" />
                      <span>{t('designerHeader.runtime')}</span>
                    </span>
                    <span className="text-[10px] text-muted-foreground">{t('designerHeader.opensInNewTab')}</span>
                  </Link>
                ) : (
                  <div className="flex items-center justify-between w-full opacity-60">
                    <span className="flex items-center gap-2">
                      <MonitorPlay size={14} className="text-slate-400" />
                      <span>{t('designerHeader.runtime')}</span>
                    </span>
                    <span className="text-[10px] text-muted-foreground">{t('designerHeader.notPublished')}</span>
                  </div>
                )}
              </DropdownMenuItem>
            )}

            {/* Xuất bản */}
            {onPublish && (
              <DropdownMenuItem
                onClick={() => setPublishDialogOpen(true)}
                disabled={!canPublish || publishPending || publishDisabled}
                className="flex items-center gap-2 px-2.5 py-2 text-xs cursor-pointer"
              >
                {publishPending ? (
                  <LoaderCircle size={14} className="animate-spin text-primary" />
                ) : (
                  <Upload size={14} />
                )}
                <span>{t('designerHeader.publish')}</span>
              </DropdownMenuItem>
            )}

            {(canControlProject || projectId || onPublish) && <DropdownMenuSeparator />}

            <DropdownMenuItem
              disabled={!screenId}
              onClick={() => {
                if (!screenId) return
                // Preview shows the saved design, so pending edits are saved first.
                void Promise.resolve(onBeforePreview?.()).finally(() => navigate(paths.preview(screenId)))
              }}
              className="flex items-center gap-2 px-2.5 py-2 text-xs cursor-pointer"
            >
              <Eye size={14} />
              <span>{t('designerHeader.preview')}</span>
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            {/* Ngôn ngữ */}
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="flex items-center gap-2 px-2.5 py-2 text-xs cursor-pointer">
                <Globe size={14} />
                <span className="flex-1">{t('common.language')}</span>
                <span className="text-[11px] text-muted-foreground mr-1 uppercase font-semibold">
                  {currentLang.code}
                </span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-40 p-1">
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <DropdownMenuItem
                    key={lang.code}
                    onClick={() => void i18n.changeLanguage(lang.code)}
                    className={cn(
                      'flex items-center justify-between px-2.5 py-1.5 text-xs cursor-pointer',
                      currentLang.code === lang.code && 'bg-primary/10 text-primary font-medium',
                    )}
                  >
                    <span>{lang.label}</span>
                    {currentLang.code === lang.code && <Check size={13} className="text-primary" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>

            {/* Giao diện */}
            <DropdownMenuItem
              onClick={toggleTheme}
              className="flex items-center justify-between px-2.5 py-2 text-xs cursor-pointer"
            >
              <span className="flex items-center gap-2">
                {isDarkMode ? (
                  <Sun size={14} className="text-amber-500" />
                ) : (
                  <Moon size={14} className="text-blue-500" />
                )}
                <span>{t('designerHeader.theme')}</span>
              </span>
              <span className="text-[11px] text-muted-foreground">
                {isDarkMode ? t('designerHeader.themeDark') : t('designerHeader.themeLight')}
              </span>
            </DropdownMenuItem>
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
                ? t('designerHeader.stopProjectConfirm')
                : t('designerHeader.startProjectConfirm')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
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
            <AlertDialogTitle>{t('designerHeader.publishDialogTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('designerHeader.publishDialogDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={publishPending}
              onClick={(event) => {
                event.preventDefault()
                onPublish?.()
                setPublishDialogOpen(false)
              }}
            >
              {publishPending ? t('designerHeader.publishing') : t('designerHeader.publish')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </header>
  )
}
