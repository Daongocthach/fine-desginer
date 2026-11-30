import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Eye, Globe, MonitorPlay, Moon, Play, Square, Sun, Upload } from 'lucide-react'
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
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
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
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { ProjectStatusBadge } from '@/features/projects/components/list/ProjectStatusBadge'
import { formatRuntimeHostPort, runtimePublicUrl } from '@/features/projects/utils'
import { SUPPORTED_LANGUAGES } from '@/i18n/config'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { selectResolvedTheme, useThemeStore } from '@/providers/theme'
import { getInitials } from '@/utils/avatar.utils'
import { cn } from '@/utils/cn'
import { getRoleLabel } from '@/utils/role-label'
import { openScreenPreview } from '../../utils/screen-preview.utils'

// Signed-in user's avatar: identity colour (data), not a theme token.
const USER_AVATAR_GRADIENT = 'linear-gradient(to bottom right, #7928ca, #8b5cf6, #2563eb)'

const ITEM_CLASS = 'flex cursor-pointer items-center gap-2 px-2.5 py-2 text-xs'

export interface HeaderUserMenuProps {
  screenId?: string
  projectId?: string
  publishedAt?: string | null
  runtimePort?: number | null
  projectStatus?: 'STOPPED' | 'RUNNING'
  projectStatusPending?: boolean
  canControlProject?: boolean
  onToggleProject?: () => void
  canPublish?: boolean
  publishPending?: boolean
  publishDisabled?: boolean
  onPublish?: () => void
  onBeforePreview?: () => Promise<unknown> | void
}

/** The signed-in user's avatar: account info, project start/stop, runtime, language and theme. */
export function HeaderUserMenu({
  screenId,
  projectId,
  publishedAt,
  runtimePort,
  projectStatus,
  projectStatusPending = false,
  canControlProject = false,
  onToggleProject,
  canPublish = false,
  publishPending = false,
  publishDisabled = false,
  onPublish,
  onBeforePreview,
}: HeaderUserMenuProps) {
  const { i18n, t } = useTranslation()
  const user = useAuthStore(selectCurrentUser)
  const isDarkMode = useThemeStore(selectResolvedTheme) === 'dark'
  const toggleTheme = useThemeStore((state) => state.toggleTheme)
  const [statusDialogOpen, setStatusDialogOpen] = useState(false)
  const currentLang = SUPPORTED_LANGUAGES.find((l) => i18n.language?.startsWith(l.code)) || SUPPORTED_LANGUAGES[0]
  const running = projectStatus === 'RUNNING'
  const displayName = user?.displayName || user?.username || 'Fine Admin'
  const initials = user?.displayName
    ? getInitials(user.displayName)
    : user?.username
      ? user.username.slice(0, 2).toUpperCase()
      : 'FA'

  return (
    <>
      <DropdownMenu>
        <SimpleTooltip content={displayName}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className="size-9 shrink-0 rounded-full p-0 hover:bg-transparent focus-visible:ring-2 focus-visible:ring-primary/40"
              aria-label={t('designerHeader.userMenu')}
            >
              <span
                data-slot="avatar"
                aria-hidden="true"
                className="flex size-8 items-center justify-center rounded-full border border-border bg-muted text-2xs font-bold text-foreground/80 transition-colors hover:border-primary/50"
              >
                {initials}
              </span>
            </Button>
          </DropdownMenuTrigger>
        </SimpleTooltip>
        <DropdownMenuContent align="end" className="w-60 p-1.5">
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            <span
              className="relative flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-primary-foreground shadow-xs"
              style={{ backgroundImage: USER_AVATAR_GRADIENT }}
            >
              {initials}
              <span className="absolute -right-0.5 -bottom-0.5 size-2 rounded-full bg-success ring-2 ring-popover" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-foreground">{displayName}</p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <Badge variant="offline">{getRoleLabel(t, user?.role || 'ADMIN')}</Badge>
                <span className="truncate text-3xs text-muted-foreground">({t('common.you')})</span>
              </div>
            </div>
          </div>
          <DropdownMenuSeparator />

          {canControlProject && onToggleProject && (
            <DropdownMenuItem
              onClick={() => setStatusDialogOpen(true)}
              disabled={projectStatusPending}
              className={cn(ITEM_CLASS, 'justify-between')}
            >
              <span className="flex items-center gap-2">
                {running ? (
                  <Square size={13} className="text-destructive" fill="currentColor" />
                ) : (
                  <Play size={13} className="text-success" fill="currentColor" />
                )}
                {running ? t('designerHeader.stopProject') : t('designerHeader.startProject')}
              </span>
              <ProjectStatusBadge status={projectStatus} />
            </DropdownMenuItem>
          )}
          {projectId && (
            // window.open inside onSelect: a Radix item wrapping an <a> can lose the new-tab click when the menu closes.
            <DropdownMenuItem
              disabled={!publishedAt}
              onSelect={() =>
                window.open(runtimePublicUrl({ id: projectId, runtimePort }), '_blank', 'noopener,noreferrer')
              }
              className={cn(ITEM_CLASS, 'justify-between')}
            >
              <span className="flex items-center gap-2">
                <MonitorPlay size={14} className={publishedAt ? 'text-primary' : 'text-muted-foreground'} />
                {t('designerHeader.runtime')}
              </span>
              <span className="font-mono text-3xs text-muted-foreground">
                {!publishedAt
                  ? t('designerHeader.notPublished')
                  : runtimePort != null
                    ? formatRuntimeHostPort({ runtimePort })
                    : t('designerHeader.opensInNewTab')}
              </span>
            </DropdownMenuItem>
          )}
          {/* Preview and publish live in the header from md; phones reach them here. */}
          <DropdownMenuItem
            disabled={!screenId}
            onClick={() => screenId && openScreenPreview(screenId, onBeforePreview)}
            className={cn(ITEM_CLASS, 'md:hidden')}
          >
            <Eye size={14} />
            {t('designerHeader.preview')}
          </DropdownMenuItem>
          {onPublish && (
            <DropdownMenuItem
              onClick={() => onPublish()}
              disabled={!canPublish || publishPending || publishDisabled}
              className={cn(ITEM_CLASS, 'md:hidden')}
            >
              {publishPending ? <Spinner className="size-3.5 text-primary" /> : <Upload size={14} />}
              {t('designerHeader.publish')}
            </DropdownMenuItem>
          )}
          {(canControlProject || projectId) && <DropdownMenuSeparator />}

          <DropdownMenuSub>
            <DropdownMenuSubTrigger className={ITEM_CLASS}>
              <Globe size={14} />
              <span className="flex-1">{t('common.language')}</span>
              <span className="mr-1 text-2xs font-semibold uppercase text-muted-foreground">{currentLang.code}</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-40 p-1">
              {SUPPORTED_LANGUAGES.map((lang) => (
                <DropdownMenuItem
                  key={lang.code}
                  onClick={() => void i18n.changeLanguage(lang.code)}
                  className={cn(
                    'flex cursor-pointer items-center justify-between px-2.5 py-1.5 text-xs',
                    currentLang.code === lang.code && 'bg-primary/10 font-medium text-primary',
                  )}
                >
                  <span>{lang.label}</span>
                  {currentLang.code === lang.code && <Check size={13} className="text-primary" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuItem onClick={toggleTheme} className={cn(ITEM_CLASS, 'justify-between')}>
            <span className="flex items-center gap-2">
              {isDarkMode ? <Sun size={14} className="text-warning" /> : <Moon size={14} className="text-primary" />}
              {t('designerHeader.theme')}
            </span>
            <span className="text-2xs text-muted-foreground">
              {isDarkMode ? t('designerHeader.themeDark') : t('designerHeader.themeLight')}
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={statusDialogOpen} onOpenChange={setStatusDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {running ? t('designerHeader.stopProject') : t('designerHeader.startProject')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {running ? t('designerHeader.stopProjectConfirm') : t('designerHeader.startProjectConfirm')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={projectStatusPending}
              onClick={(event) => {
                event.preventDefault()
                onToggleProject?.()
                setStatusDialogOpen(false)
              }}
              className={running ? 'bg-destructive text-destructive-foreground' : undefined}
            >
              {running ? <Square size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
              {running ? t('designerHeader.stopProject') : t('designerHeader.startProject')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
