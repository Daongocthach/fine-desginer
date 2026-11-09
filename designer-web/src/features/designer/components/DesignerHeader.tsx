import { useState, type ReactNode } from 'react'
import { paths, ROUTES } from '@/constants/routes'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Cloud,
  CloudOff,
  Eye,
  Globe,
  Grip,
  MonitorPlay,
  Moon,
  Play,
  Square,
  Sun,
  Upload,
  Users,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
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
import { FineLogo } from '@/common/components/FineLogo'
import { Badge } from '@/common/components/ui/badge'
import { CountBadge } from '@/common/components/ui/count-badge'
import { ProjectStatusBadge } from '@/features/projects/components/list/ProjectStatusBadge'
import { formatRuntimeHostPort, runtimePublicUrl } from '@/features/projects/utils'
import { Button } from '@/common/components/ui/button'
import { Separator } from '@/common/components/ui/separator'
import { Spinner } from '@/common/components/ui/spinner'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { selectResolvedTheme, useThemeStore } from '@/providers/theme'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import type { ProjectPresenceUser } from '@/features/designer/types'
import { getAvatarStyle, getInitials } from '@/utils/avatar.utils'
import { getRoleLabel } from '@/utils/role-label'
import { otherOnlineUsers } from '../utils/presence-client.utils'
import { SUPPORTED_LANGUAGES } from '@/i18n/config'
import { cn } from '@/utils/cn'
import { useSimulatorStatus } from '../hooks/useSimulatorValues'

/** Collaborator avatars shown in the header stack before the +N chip. */
const MAX_STACKED_COLLABORATORS = 3
// Signed-in user's avatar: identity colour (data), not a theme token.
const USER_AVATAR_GRADIENT = 'linear-gradient(to bottom right, #7928ca, #8b5cf6, #2563eb)'

interface DesignerHeaderProps {
  projectName?: string
  screenName?: string
  screenId?: string
  projectId?: string
  publishedAt?: string | null
  runtimePort?: number | null
  /** `conflict`: the screen was saved elsewhere and this copy can no longer be saved. */
  /** `readOnly`: VIEW access, changes are not saved. */
  saveState?: 'idle' | 'dirty' | 'saving' | 'saved' | 'error' | 'conflict' | 'readOnly' | string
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
  /** Project navigation shown under the project and screen name. */
  navigation?: ReactNode
}

export function DesignerHeader({
  onBeforePreview,
  navigation,
  projectName,
  screenName,
  screenId,
  projectId,
  publishedAt,
  runtimePort,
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
  const isDarkMode = resolvedTheme === 'dark'
  const isAutosaving = saveState === 'dirty' || saveState === 'saving'
  const saveFailed = saveState === 'error' || saveState === 'conflict'
  const saveStatusLabel =
    saveState === 'readOnly'
      ? t('designerHeader.readOnly')
      : saveState === 'conflict'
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
    return { ...person, name, initials, avatarStyle: getAvatarStyle(initials) }
  })
  const visibleCollaborators = collaborators.slice(0, MAX_STACKED_COLLABORATORS)
  const hiddenCollaborators = collaborators.length - visibleCollaborators.length
  const onlineCount = collaborators.length + 1

  return (
    // Grid: back button, project/screen name and controls on top; the menu below, under the name from lg
    // (wrapping beside the controls column), across the full width on narrower screens.
    <header className="z-30 grid shrink-0 select-none grid-cols-[auto_minmax(0,1fr)_auto] grid-rows-[3.5rem] items-center gap-x-3 border-b border-border bg-card px-4 max-md:gap-x-1.5 max-md:px-2 pt-[env(safe-area-inset-top,0px)] text-foreground">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon" className="h-9 w-9 text-foreground/80 hover:text-foreground">
          <Link to={ROUTES.projects} aria-label={t('designerHeader.backToProjects')}>
            <ArrowLeft size={20} />
          </Link>
        </Button>
        <Separator orientation="vertical" className="h-8 max-md:hidden" />
      </div>
      <p className="flex min-w-0 items-center gap-3 text-base">
        <FineLogo size={30} className="max-md:hidden" />
        {/* Phones show only the screen name; the project is one tap back. */}
        <SimpleTooltip content={projectName}>
          <span className="truncate font-semibold text-foreground max-md:hidden">{projectName}</span>
        </SimpleTooltip>
        <ChevronRight size={16} className="shrink-0 text-muted-foreground max-md:hidden" aria-hidden="true" />
        <span className="min-w-[3rem] truncate text-muted-foreground max-md:font-semibold max-md:text-foreground">
          {screenName ?? t('designerHeader.untitledScreen')}
        </span>
      </p>

      <div className="flex shrink-0 items-center gap-1.5">
        {/* Simulation */}
        {onToggleSimulator && (
          <div className="flex items-center">
            <SimpleTooltip
              content={simulatorEnabled ? t('designerHeader.simulatorOff') : t('designerHeader.simulatorOn')}
            >
              <Toggle
                variant="outline"
                size="sm"
                pressed={simulatorEnabled}
                onPressedChange={() => onToggleSimulator()}
                className={cn(
                  'h-9 gap-2 px-3 font-medium transition-all shadow-none',
                  simulatorEnabled
                    ? 'border-success bg-success text-success-foreground hover:bg-success/90 hover:border-success/90 data-[state=on]:border-success data-[state=on]:bg-success data-[state=on]:text-success-foreground'
                    : 'border-border bg-card text-foreground/80 hover:border-muted-foreground/30 hover:bg-accent hover:text-foreground',
                )}
                aria-label={simulatorEnabled ? t('designerHeader.simulatorOff') : t('designerHeader.simulatorOn')}
              >
                <Play
                  size={15}
                  fill="currentColor"
                  className={cn(
                    simulatorEnabled && simulatorStatus === 'loading' && 'animate-pulse',
                    simulatorEnabled ? 'text-success-foreground' : 'text-success',
                  )}
                />
                <span className="hidden text-sm leading-none sm:inline">{t('designerHeader.simulator')}</span>
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    simulatorStatus === 'error'
                      ? 'bg-destructive'
                      : simulatorEnabled && simulatorStatus === 'connected'
                        ? 'bg-success-foreground/80'
                        : simulatorEnabled
                          ? 'bg-success-foreground/60'
                          : 'bg-muted-foreground/40',
                  )}
                />
              </Toggle>
            </SimpleTooltip>
          </div>
        )}

        {/* 1. Cloud Save Status / Publication Dropdown */}
        <DropdownMenu>
          <SimpleTooltip content={saveStatusLabel}>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={cn(
                  'relative shrink-0 rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-0',
                  saveFailed
                    ? 'border border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/10 hover:text-destructive'
                    : isAutosaving
                      ? 'border border-warning/30 bg-warning/10 text-warning hover:bg-warning/10 hover:text-warning'
                      : 'border border-success/30 bg-success/10 text-success hover:bg-success/15 hover:text-success',
                )}
                aria-label={saveStatusLabel}
              >
                {isAutosaving ? (
                  <Spinner className="size-4" />
                ) : saveFailed ? (
                  <CloudOff size={16} />
                ) : (
                  <Cloud size={18} strokeWidth={2} />
                )}
              </Button>
            </DropdownMenuTrigger>
          </SimpleTooltip>
          <DropdownMenuContent align="end" className="w-56 p-1.5">
            <div className="flex items-center gap-2 px-2.5 py-1.5 text-xs">
              <SaveStatusIcon
                size={14}
                className={
                  saveFailed ? 'text-destructive' : isAutosaving ? 'animate-spin text-warning' : 'text-success'
                }
              />
              <span className="font-medium text-foreground/80">{saveStatusLabel}</span>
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
              <DropdownMenuItem asChild className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs cursor-pointer">
                {runtimePort != null ? (
                  <a
                    href={runtimePublicUrl({ id: projectId, runtimePort })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between w-full"
                  >
                    <span className="flex items-center gap-2">
                      <MonitorPlay size={14} />
                      <span>{t('designerHeader.runtime')}</span>
                    </span>
                    <span className="text-3xs text-muted-foreground font-mono">
                      {formatRuntimeHostPort({ runtimePort })}
                    </span>
                  </a>
                ) : (
                  <Link to={paths.runtime(projectId ?? '')} target="_blank" rel="noreferrer">
                    <MonitorPlay size={14} />
                    <span>{t('designerHeader.runtime')}</span>
                  </Link>
                )}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Divider */}
        <Separator orientation="vertical" className="h-4 max-md:hidden" />

        {/* 2. User Avatar */}
        <DropdownMenu>
          <SimpleTooltip
            content={collaborators.length > 0 ? collaborators.map((person) => person.name).join(', ') : undefined}
          >
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className={cn(
                  'h-11 shrink-0 gap-0 rounded-full hover:bg-accent focus-visible:ring-2 focus-visible:ring-primary/40 transition-colors',
                  collaborators.length > 0 ? 'px-1.5 py-0' : 'p-0.5 w-11',
                )}
                aria-label={
                  collaborators.length > 0
                    ? t('designerHeader.onlineUsers', { count: onlineCount })
                    : user?.displayName || t('common.profile')
                }
              >
                <div className="flex items-center -space-x-2" aria-hidden="true">
                  <SimpleTooltip content={user?.displayName || user?.username}>
                    <span
                      data-slot="avatar"
                      className="relative z-30 flex h-9 w-9 items-center justify-center rounded-full border-2 border-card text-xs font-bold text-primary-foreground shadow-xs"
                      style={{ backgroundImage: USER_AVATAR_GRADIENT }}
                    >
                      {userInitials}
                      <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border border-card bg-success" />
                    </span>
                  </SimpleTooltip>
                  {visibleCollaborators.map((person, index) => (
                    <SimpleTooltip key={person.id} content={person.name}>
                      <span
                        data-slot="avatar"
                        style={{ zIndex: 20 - index, ...person.avatarStyle }}
                        className="relative flex h-9 w-9 items-center justify-center rounded-full border-2 border-card text-xs font-semibold shadow-xs"
                      >
                        {person.initials}
                        <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border border-card bg-success" />
                      </span>
                    </SimpleTooltip>
                  ))}
                  {hiddenCollaborators > 0 && (
                    <span
                      data-slot="avatar"
                      className="relative z-0 flex h-9 w-9 items-center justify-center rounded-full border-2 border-card bg-muted text-xs font-bold text-foreground/80 shadow-xs"
                    >
                      +{hiddenCollaborators}
                    </span>
                  )}
                </div>
              </Button>
            </DropdownMenuTrigger>
          </SimpleTooltip>
          <DropdownMenuContent align="end" className="w-56 p-2">
            <div className="flex items-center gap-2.5 px-2 py-1.5">
              <span
                className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-primary-foreground shadow-xs"
                style={{ backgroundImage: USER_AVATAR_GRADIENT }}
              >
                {userInitials}
                <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-success ring-2 ring-popover" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-foreground">
                  {user?.displayName || user?.username || 'Fine Admin'}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <Badge variant="offline">{getRoleLabel(t, user?.role || 'ADMIN')}</Badge>
                  <span className="text-3xs text-muted-foreground truncate">({t('common.you')})</span>
                </div>
              </div>
            </div>

            {collaborators.length > 0 && (
              <>
                <DropdownMenuSeparator className="my-1.5" />
                <div className="flex items-center justify-between px-2 py-1 text-2xs font-semibold text-muted-foreground uppercase tracking-wider">
                  <span className="flex items-center gap-1.5">
                    <Users size={12} className="text-success" />
                    {t('designerHeader.onlineNow')}
                  </span>
                  <CountBadge value={onlineCount} />
                </div>
                <div className="max-h-48 space-y-1 overflow-y-auto pt-1">
                  {collaborators.map((person) => {
                    const { name, initials } = person
                    return (
                      <div
                        key={person.id}
                        className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-xs hover:bg-accent/70 transition-colors"
                      >
                        <span
                          className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-3xs font-semibold"
                          style={person.avatarStyle}
                        >
                          {initials}
                          <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-success ring-1 ring-popover" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-foreground text-xs">{name}</span>
                          {person.role && (
                            <Badge variant="offline" className="mt-0.5">
                              {getRoleLabel(t, person.role)}
                            </Badge>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Divider */}
        <Separator orientation="vertical" className="h-4 max-md:hidden" />

        {/* 3. Options menu */}
        <DropdownMenu>
          <SimpleTooltip content={t('designerHeader.optionsMenu')}>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-foreground/80 hover:bg-accent hover:text-foreground transition-colors"
                aria-label={t('designerHeader.optionsMenu')}
              >
                <Grip size={18} />
              </Button>
            </DropdownMenuTrigger>
          </SimpleTooltip>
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
                    <Square size={13} className="text-destructive" fill="currentColor" />
                  ) : (
                    <Play size={13} className="text-success" fill="currentColor" />
                  )}
                  <span>
                    {projectStatus === 'RUNNING' ? t('designerHeader.stopProject') : t('designerHeader.startProject')}
                  </span>
                </span>
                <ProjectStatusBadge status={projectStatus} />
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
                  runtimePort != null ? (
                    <a
                      href={runtimePublicUrl({ id: projectId, runtimePort })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between w-full"
                    >
                      <span className="flex items-center gap-2">
                        <MonitorPlay size={14} className="text-primary" />
                        <span>{t('designerHeader.runtime')}</span>
                      </span>
                      <span className="text-3xs text-muted-foreground font-mono">
                        {formatRuntimeHostPort({ runtimePort })}
                      </span>
                    </a>
                  ) : (
                    <Link
                      to={paths.runtime(projectId ?? '')}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between w-full"
                    >
                      <span className="flex items-center gap-2">
                        <MonitorPlay size={14} className="text-primary" />
                        <span>{t('designerHeader.runtime')}</span>
                      </span>
                      <span className="text-3xs text-muted-foreground">{t('designerHeader.opensInNewTab')}</span>
                    </Link>
                  )
                ) : (
                  <div className="flex items-center justify-between w-full opacity-60">
                    <span className="flex items-center gap-2">
                      <MonitorPlay size={14} className="text-muted-foreground" />
                      <span>{t('designerHeader.runtime')}</span>
                    </span>
                    <span className="text-3xs text-muted-foreground">{t('designerHeader.notPublished')}</span>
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
                {publishPending ? <Spinner className="size-3.5 text-primary" /> : <Upload size={14} />}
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
                <span className="text-2xs text-muted-foreground mr-1 uppercase font-semibold">{currentLang.code}</span>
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
                {isDarkMode ? <Sun size={14} className="text-warning" /> : <Moon size={14} className="text-primary" />}
                <span>{t('designerHeader.theme')}</span>
              </span>
              <span className="text-2xs text-muted-foreground">
                {isDarkMode ? t('designerHeader.themeDark') : t('designerHeader.themeLight')}
              </span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {navigation && (
        <div className="col-span-3 -mx-4 flex min-h-12 min-w-0 items-end border-t border-border/60 px-4 pt-2 max-md:-mx-2 max-md:px-2">
          {navigation}
        </div>
      )}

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
