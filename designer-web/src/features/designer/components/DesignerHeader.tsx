import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  Cloud,
  CloudOff,
  Eye,
  Hand,
  LoaderCircle,
  Moon,
  MousePointer2,
  Radio,
  Redo2,
  Sun,
  Undo2,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import FineLogo from '@/components/common/FineLogo'
import LanguageSwitcher from '@/components/common/LanguageSwitcher'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/hooks/use-theme'

interface DesignerHeaderProps {
  projectName?: string
  screenName?: string
  zoom?: number
  onZoomChange?: (zoom: number) => void
  screenId?: string
  saveState?: 'idle' | 'dirty' | 'saving' | 'saved' | 'error' | string
  onUndo?: () => void
  onRedo?: () => void
  canUndo?: boolean
  canRedo?: boolean
  activeTool?: 'select' | 'pan'
  onToolChange?: (tool: 'select' | 'pan') => void
  simulatorEnabled?: boolean
  simulatorStatus?: 'idle' | 'loading' | 'connected' | 'error'
  onToggleSimulator?: () => void
}

export default function DesignerHeader({
  projectName,
  screenName = 'Untitled screen',
  screenId,
  saveState = 'idle',
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
  activeTool = 'select',
  onToolChange,
  simulatorEnabled = false,
  simulatorStatus = 'idle',
  onToggleSimulator,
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
    <header className="z-30 flex h-14 shrink-0 select-none items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 text-slate-800 shadow-xs dark:border-slate-800/90 dark:bg-[#080e1a] dark:text-slate-100">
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
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{screenName}</p>
          <p className="text-[10px] text-slate-500">{projectName || 'Designer'}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700/80 dark:bg-[#0b1424]">
          <Button
            type="button"
            variant={activeTool === 'select' ? 'default' : 'ghost'}
            size="icon"
            onClick={() => onToolChange?.('select')}
            className={`h-7 w-7 ${activeTool === 'select' ? 'bg-blue-600 !text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'}`}
            title={t('designerHeader.selectTool')}
            aria-label={t('designerHeader.selectTool')}
          >
            <MousePointer2 size={14} />
          </Button>
          <Button
            type="button"
            variant={activeTool === 'pan' ? 'default' : 'ghost'}
            size="icon"
            onClick={() => onToolChange?.('pan')}
            className={`h-7 w-7 ${activeTool === 'pan' ? 'bg-blue-600 !text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'}`}
            title={t('designerHeader.panTool')}
            aria-label={t('designerHeader.panTool')}
          >
            <Hand size={14} />
          </Button>
        </div>
        <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700/80 dark:bg-[#0b1424]">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onUndo}
            disabled={!canUndo}
            className="h-7 w-7 text-slate-600 hover:text-slate-900 disabled:opacity-40 dark:text-slate-400 dark:hover:text-white"
            title={t('designerHeader.undo')}
            aria-label={t('designerHeader.undo')}
          >
            <Undo2 size={14} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onRedo}
            disabled={!canRedo}
            className="h-7 w-7 text-slate-600 hover:text-slate-900 disabled:opacity-40 dark:text-slate-400 dark:hover:text-white"
            title={t('designerHeader.redo')}
            aria-label={t('designerHeader.redo')}
          >
            <Redo2 size={14} />
          </Button>
        </div>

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
