import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Eye, Globe, History, Menu, MonitorPlay, Moon, Play, Square, Sun, Upload } from 'lucide-react'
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
import { formatRuntimeHostPort, runtimePublicUrl } from '@/features/projects/utils'
import { SUPPORTED_LANGUAGES } from '@/i18n/config'
import { selectResolvedTheme, useThemeStore } from '@/providers/theme'
import { cn } from '@/utils/cn'
import { openScreenPreview } from '../../utils/screen-preview.utils'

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
  onShowReleases?: () => void
  onBeforePreview?: () => Promise<unknown> | void
  simulatorEnabled?: boolean
  simulatorStatus?: 'idle' | 'loading' | 'connected' | 'error'
  onToggleSimulator?: () => void
}

/** Project menu: simulator, preview, start/stop, publish, runtime and releases (plus language and theme on phones). A dot on the button shows the simulator is on. */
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
  onShowReleases,
  onBeforePreview,
  simulatorEnabled = false,
  simulatorStatus = 'idle',
  onToggleSimulator,
}: HeaderUserMenuProps) {
  const { i18n, t } = useTranslation()
  const isDarkMode = useThemeStore(selectResolvedTheme) === 'dark'
  const toggleTheme = useThemeStore((state) => state.toggleTheme)
  const [statusDialogOpen, setStatusDialogOpen] = useState(false)
  const currentLang = SUPPORTED_LANGUAGES.find((l) => i18n.language?.startsWith(l.code)) || SUPPORTED_LANGUAGES[0]
  const running = projectStatus === 'RUNNING'

  return (
    <>
      <DropdownMenu>
        <SimpleTooltip content={t('designerHeader.projectMenu')}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="relative size-9 shrink-0 text-foreground/80"
              aria-label={t('designerHeader.projectMenu')}
            >
              <Menu size={18} aria-hidden="true" />
              {simulatorEnabled && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute right-1.5 top-1.5 size-2 rounded-full ring-2 ring-card',
                    simulatorStatus === 'error' ? 'bg-destructive' : 'bg-success',
                    simulatorStatus === 'loading' && 'animate-pulse',
                  )}
                />
              )}
            </Button>
          </DropdownMenuTrigger>
        </SimpleTooltip>
        <DropdownMenuContent align="end" className="w-60 p-1.5">
          {onToggleSimulator && (
            <DropdownMenuItem
              onSelect={(event) => {
                event.preventDefault()
                onToggleSimulator()
              }}
              className={cn(ITEM_CLASS, 'justify-between')}
            >
              <span className="flex items-center gap-2">
                <Play size={14} className={cn(simulatorEnabled && 'text-success')} />
                {simulatorEnabled ? t('designerHeader.simulatorOff') : t('designerHeader.simulatorOn')}
              </span>
              {simulatorEnabled && (
                <span
                  className={cn(
                    'size-2 rounded-full',
                    simulatorStatus === 'error' ? 'bg-destructive' : 'bg-success',
                    simulatorStatus === 'loading' && 'animate-pulse',
                  )}
                />
              )}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            disabled={!screenId}
            onClick={() => screenId && openScreenPreview(screenId, onBeforePreview)}
            className={ITEM_CLASS}
          >
            <Eye size={14} />
            {t('designerHeader.preview')}
          </DropdownMenuItem>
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
                {running ? t('designerHeader.stopProjectAction') : t('designerHeader.startProjectAction')}
              </span>
            </DropdownMenuItem>
          )}
          {onPublish && canPublish && (
            <DropdownMenuItem
              onClick={() => onPublish()}
              disabled={publishPending || publishDisabled}
              className={cn(ITEM_CLASS, 'justify-between')}
            >
              <span className="flex items-center gap-2">
                {publishPending ? <Spinner className="size-3.5 text-primary" /> : <Upload size={14} />}
                {t('designerHeader.publishNewVersion')}
              </span>
              {publishDisabled && (
                <span className="truncate text-3xs text-muted-foreground">{t('designerHeader.saving')}</span>
              )}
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
                <MonitorPlay size={14} />
                {t('designerHeader.viewProject')}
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
          {onShowReleases && (
            <DropdownMenuItem onClick={() => onShowReleases()} className={ITEM_CLASS}>
              <History size={14} />
              {t('designerHeader.viewReleases')}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator className="md:hidden" />
          {/* Language and theme sit in the header pill from md; phones reach them here. */}
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className={cn(ITEM_CLASS, 'md:hidden')}>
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
          <DropdownMenuItem onClick={toggleTheme} className={cn(ITEM_CLASS, 'justify-between md:hidden')}>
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
