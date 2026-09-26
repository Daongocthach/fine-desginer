import { useTranslation } from 'react-i18next'
import { ArrowLeft, Cloud, CloudOff, Eye, LoaderCircle, Moon, Radio, Sun } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import FineLogo from '@/components/common/FineLogo'
import LanguageSwitcher from '@/components/common/LanguageSwitcher'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { ProjectLanguage } from '@/features/projects/project-localization.types'
import { useTheme } from '@/hooks/use-theme'

interface DesignerHeaderProps {
  projectName?: string
  screenName?: string
  zoom?: number
  onZoomChange?: (zoom: number) => void
  screenId?: string
  saveState?: 'idle' | 'dirty' | 'saving' | 'saved' | 'error' | string
  simulatorEnabled?: boolean
  simulatorStatus?: 'idle' | 'loading' | 'connected' | 'error'
  onToggleSimulator?: () => void
  projectStatus?: 'STOPPED' | 'RUNNING'
  projectStatusPending?: boolean
  canControlProject?: boolean
  onToggleProject?: () => void
  projectLanguages?: ProjectLanguage[]
  editingLocale?: string
  localeSwitchPending?: boolean
  onEditingLocaleChange?: (locale: string) => void
}

export default function DesignerHeader({
  projectName,
  screenName = 'Untitled screen',
  screenId,
  saveState = 'idle',
  simulatorEnabled = false,
  simulatorStatus = 'idle',
  onToggleSimulator,
  projectStatus,
  projectStatusPending = false,
  canControlProject = false,
  onToggleProject,
  projectLanguages = [],
  editingLocale,
  localeSwitchPending = false,
  onEditingLocaleChange,
}: DesignerHeaderProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { resolvedTheme, toggleTheme } = useTheme()
  const isDarkMode = resolvedTheme === 'dark'
  const isAutosaving = saveState === 'dirty' || saveState === 'saving'
  const saveStatusLabel =
    saveState === 'error'
      ? t('designerHeader.saveFailed')
      : isAutosaving
        ? t('designerHeader.saving')
        : t('designerHeader.saved')
  const saveStatusVariant = saveState === 'error' ? 'destructive' : isAutosaving ? 'info' : 'active'
  const SaveStatusIcon = saveState === 'error' ? CloudOff : isAutosaving ? LoaderCircle : Cloud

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
        {editingLocale && projectLanguages.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-medium text-muted-foreground">Đang chỉnh sửa</span>
            <Select value={editingLocale} onValueChange={onEditingLocaleChange} disabled={localeSwitchPending}>
              <SelectTrigger className="h-8 w-36 text-xs" aria-label="Locale đang chỉnh sửa">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {projectLanguages.map((language) => (
                  <SelectItem key={language.locale} value={language.locale}>
                    {language.displayName} ({language.locale}){language.isDefault ? ' · mặc định' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <LanguageSwitcher />

        {projectStatus && (
          <div
            className={`group relative flex h-9 items-center overflow-hidden rounded-full border p-1 shadow-sm transition-all duration-300 ${
              projectStatus === 'RUNNING'
                ? 'border-emerald-400/40 bg-emerald-50/90 shadow-emerald-500/15 dark:border-emerald-400/25 dark:bg-emerald-950/35 dark:shadow-emerald-400/10'
                : 'border-slate-200 bg-slate-100/90 dark:border-slate-700 dark:bg-slate-900/90'
            }`}
          >
            {projectStatus === 'RUNNING' && (
              <span className="pointer-events-none absolute inset-0 bg-linear-to-r from-transparent via-emerald-300/15 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
            )}
            <div className="relative flex items-center gap-2 pl-2 pr-2.5">
              <span className="relative flex h-2.5 w-2.5 items-center justify-center">
                {projectStatus === 'RUNNING' && (
                  <span className="absolute h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50 motion-reduce:animate-none" />
                )}
                <span
                  className={`relative h-2 w-2 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                    projectStatus === 'RUNNING'
                      ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.9)]'
                      : 'bg-slate-400'
                  }`}
                />
              </span>
              <span
                className={`text-[10px] font-bold tracking-[0.12em] ${
                  projectStatus === 'RUNNING'
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {projectStatus === 'RUNNING'
                  ? t('designerHeader.projectRunning')
                  : t('designerHeader.projectStoppedStatus')}
              </span>
            </div>
            {onToggleProject && (
              <Button
                type="button"
                variant={projectStatus === 'RUNNING' ? 'destructive' : 'default'}
                size="sm"
                disabled={projectStatusPending || !canControlProject}
                onClick={onToggleProject}
                className={`relative h-7 rounded-full gap-1.5 px-3 text-[11px] font-bold tracking-wide shadow-md transition-all duration-200 hover:-translate-y-px active:translate-y-0 ${
                  projectStatus === 'RUNNING'
                    ? 'border-rose-400/40 bg-linear-to-b from-rose-500 to-rose-600 shadow-rose-500/25 hover:from-rose-400 hover:to-rose-600'
                    : 'border-emerald-400/40 bg-linear-to-b from-emerald-500 to-emerald-600 shadow-emerald-500/30 hover:from-emerald-400 hover:to-emerald-600'
                }`}
                title={!canControlProject ? t('designerHeader.adminRequired') : undefined}
              >
                {projectStatusPending ? <LoaderCircle size={14} className="animate-spin" /> : null}
                <span>
                  {projectStatus === 'RUNNING' ? t('designerHeader.stopProject') : t('designerHeader.startProject')}
                </span>
              </Button>
            )}
          </div>
        )}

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

        {onToggleSimulator && (
          <Button
            type="button"
            variant={simulatorEnabled ? 'default' : 'outline'}
            onClick={onToggleSimulator}
            className={`h-8 gap-1.5 text-xs ${
              simulatorEnabled
                ? 'bg-primary !text-white hover:bg-primary/90 shadow-xs'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-[#0b1424] dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
            title={simulatorEnabled ? t('designerHeader.simulatorOff') : t('designerHeader.simulatorOn')}
            aria-pressed={simulatorEnabled}
          >
            <Radio size={14} className={simulatorEnabled && simulatorStatus === 'loading' ? 'animate-pulse' : ''} />
            <span className="hidden lg:inline">{t('designerHeader.simulator')}</span>
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                simulatorStatus === 'error'
                  ? 'bg-rose-500'
                  : simulatorEnabled && simulatorStatus === 'connected'
                    ? 'bg-emerald-400'
                    : 'bg-slate-400'
              }`}
            />
          </Button>
        )}

        <Button
          type="button"
          variant="outline"
          onClick={() => navigate(`/preview/${screenId ?? 'demo-screen'}`)}
          className="h-8 gap-1.5 border-slate-200 bg-white text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-[#0b1424] dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Eye size={14} />
          <span className="hidden sm:inline">{t('designerHeader.preview')}</span>
        </Button>

        <Badge
          variant={saveStatusVariant}
          size="md"
          className="h-8 px-2.5"
          role="status"
          aria-live="polite"
          title={saveStatusLabel}
        >
          <SaveStatusIcon size={14} className={saveState === 'saving' ? 'animate-spin' : undefined} />
          <span className="hidden sm:inline">{saveStatusLabel}</span>
        </Badge>
      </div>
    </header>
  )
}
