import { useMemo } from 'react'
import {
  ArrowLeft,
  Eye,
  Hand,
  MousePointer2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  Radio,
  Save,
  Undo2,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import FineLogo from '@/components/common/FineLogo'
import LanguageSwitcher from '@/components/common/LanguageSwitcher'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

interface DesignerHeaderProps {
  projectName?: string
  screenName?: string
  zoom?: number
  onZoomChange?: (zoom: number) => void
  screenId?: string
  saveState?: 'idle' | 'dirty' | 'saving' | 'saved' | 'error' | string
  onSave?: () => void
  onUndo?: () => void
  onRedo?: () => void
  canUndo?: boolean
  canRedo?: boolean
  activeTool?: 'select' | 'pan'
  onToolChange?: (tool: 'select' | 'pan') => void
  leftSidebarOpen?: boolean
  rightSidebarOpen?: boolean
  onToggleLeftSidebar?: () => void
  onToggleRightSidebar?: () => void
  simulatorEnabled?: boolean
  simulatorStatus?: 'idle' | 'loading' | 'connected' | 'error'
  onToggleSimulator?: () => void
}

export default function DesignerHeader({
  projectName,
  screenName = 'Untitled screen',
  zoom = 100,
  onZoomChange,
  screenId,
  saveState = 'idle',
  onSave,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
  activeTool = 'select',
  onToolChange,
  leftSidebarOpen = true,
  rightSidebarOpen = true,
  onToggleLeftSidebar,
  onToggleRightSidebar,
  simulatorEnabled = false,
  simulatorStatus = 'idle',
  onToggleSimulator,
}: DesignerHeaderProps) {
  const navigate = useNavigate()
  const status = saveStatus(saveState)

  const zoomLevels = useMemo(() => {
    const defaults = [25, 50, 75, 100, 125, 150, 175, 200]
    if (!defaults.includes(zoom)) {
      return [...defaults, zoom].sort((a, b) => a - b)
    }
    return defaults
  }, [zoom])

  return (
    <header className="z-30 flex h-14 shrink-0 select-none items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 text-slate-800 shadow-xs dark:border-slate-800/90 dark:bg-[#080e1a] dark:text-slate-100">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <Link to="/projects" aria-label="Quay lại danh sách dự án">
            <ArrowLeft size={16} />
          </Link>
        </Button>
        <FineLogo size={23} />
        {onToggleLeftSidebar && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onToggleLeftSidebar}
            className={`h-8 w-8 transition ${
              leftSidebarOpen
                ? 'text-blue-600 bg-blue-50 hover:bg-blue-100 dark:text-blue-400 dark:bg-blue-600/15 dark:hover:bg-blue-600/25 dark:hover:text-blue-300'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
            }`}
            title={leftSidebarOpen ? 'Thu gọn thanh bên trái' : 'Mở thanh bên trái'}
            aria-label={leftSidebarOpen ? 'Thu gọn thanh bên trái' : 'Mở thanh bên trái'}
          >
            {leftSidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
          </Button>
        )}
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
            title="Select (V)"
            aria-label="Select tool"
          >
            <MousePointer2 size={14} />
          </Button>
          <Button
            type="button"
            variant={activeTool === 'pan' ? 'default' : 'ghost'}
            size="icon"
            onClick={() => onToolChange?.('pan')}
            className={`h-7 w-7 ${activeTool === 'pan' ? 'bg-blue-600 !text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'}`}
            title="Hand (H)"
            aria-label="Hand tool"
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
            title="Hoàn tác (Ctrl+Z)"
            aria-label="Undo"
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
            title="Làm lại (Ctrl+Shift+Z / Ctrl+Y)"
            aria-label="Redo"
          >
            <Redo2 size={14} />
          </Button>
        </div>

        <Select value={String(zoom)} onValueChange={(value) => onZoomChange?.(Number(value))}>
          <SelectTrigger
            className="h-8 w-[78px] justify-between border-slate-200 bg-white px-2 text-[11px] font-mono text-slate-800 dark:border-slate-700/80 dark:bg-[#0b1424] dark:text-slate-200"
            title="Thu phóng (Ctrl + / Ctrl - / Ctrl 0)"
            aria-label="Tỷ lệ thu phóng canvas"
          >
            <SelectValue placeholder={`${zoom}%`} />
          </SelectTrigger>
          <SelectContent className="min-w-[78px] text-[11px]">
            {zoomLevels.map((value) => (
              <SelectItem key={value} value={String(value)} className="text-[11px]">
                {value}%
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {onToggleSimulator && (
          <Button
            type="button"
            variant={simulatorEnabled ? 'default' : 'outline'}
            onClick={onToggleSimulator}
            className={`h-8 gap-1.5 text-xs ${
              simulatorEnabled
                ? 'bg-emerald-600 !text-white hover:bg-emerald-500'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-[#0b1424] dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
            title={simulatorEnabled ? 'Tắt dữ liệu mô phỏng' : 'Bật dữ liệu mô phỏng'}
            aria-pressed={simulatorEnabled}
          >
            <Radio size={14} className={simulatorEnabled && simulatorStatus === 'loading' ? 'animate-pulse' : ''} />
            <span className="hidden lg:inline">Simulator</span>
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

        <div className="hidden items-center gap-1.5 px-2 text-xs text-slate-500 dark:text-slate-400 sm:flex">
          <span className={`h-2 w-2 rounded-full ${status.dot}`} />
          <span>{status.label}</span>
        </div>

        {onToggleRightSidebar && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onToggleRightSidebar}
            className={`h-8 w-8 transition ${
              rightSidebarOpen
                ? 'text-blue-600 bg-blue-50 hover:bg-blue-100 dark:text-blue-400 dark:bg-blue-600/15 dark:hover:bg-blue-600/25 dark:hover:text-blue-300'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
            }`}
            title={rightSidebarOpen ? 'Thu gọn thanh thuộc tính (Ctrl+\\)' : 'Mở thanh thuộc tính (Ctrl+\\)'}
            aria-label={rightSidebarOpen ? 'Thu gọn thanh thuộc tính' : 'Mở thanh thuộc tính'}
          >
            {rightSidebarOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
          </Button>
        )}

        <LanguageSwitcher />

        <Button
          type="button"
          variant="outline"
          onClick={() => navigate(`/preview/${screenId ?? 'demo-screen'}`)}
          className="h-8 gap-1.5 border-slate-200 bg-white text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-[#0b1424] dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Eye size={14} />
          <span className="hidden sm:inline">Preview</span>
        </Button>
        <Button
          type="button"
          onClick={onSave}
          disabled={!onSave || saveState === 'saving'}
          className="h-8 gap-1.5 bg-primary text-xs !text-white hover:bg-primary/90"
          title="Lưu thiết kế (Ctrl+S)"
        >
          <Save size={14} />
          <span>{saveState === 'saving' ? 'Saving…' : 'Save'}</span>
        </Button>
      </div>
    </header>
  )
}

function saveStatus(state: DesignerHeaderProps['saveState']) {
  if (state === 'saving') return { label: 'Đang lưu…', dot: 'bg-blue-400 animate-pulse' }
  if (state === 'dirty') return { label: 'Chưa lưu', dot: 'bg-amber-400' }
  if (state === 'error') return { label: 'Lưu thất bại', dot: 'bg-rose-400' }
  return { label: 'Đã lưu', dot: 'bg-emerald-400' }
}
