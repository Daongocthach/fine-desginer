import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Undo2,
  Redo2,
  Eye,
  Send,
  Hand,
  MousePointer2,
  Square,
  Slash,
  Type,
  Image as ImageIcon,
  Sliders,
  Grid,
  Layers,
  Lock,
  ChevronRight,
  Monitor,
} from 'lucide-react'
import FineLogo from '../../../components/common/FineLogo'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from '@/components/ui/sonner'

interface DesignerHeaderProps {
  projectName?: string
  screenName?: string
  onToolChange?: (tool: string) => void
  activeTool?: string
  zoom?: number
  onZoomChange?: (zoom: number) => void
}

export default function DesignerHeader({
  projectName = 'Boiler System',
  screenName = '001 - Overview',
  onToolChange,
  activeTool = 'pan',
  zoom = 100,
  onZoomChange,
}: DesignerHeaderProps) {
  const navigate = useNavigate()
  const [currentTool, setCurrentTool] = useState(activeTool)

  const handleToolSelect = (tool: string) => {
    setCurrentTool(tool)
    onToolChange?.(tool)
  }

  const handlePublish = () => {
    toast.success('Đã xuất bản màn hình HMI thành công!')
  }

  return (
    <header className="h-14 bg-[#080e1a] border-b border-slate-800/90 px-4 flex items-center justify-between gap-3 select-none shrink-0 z-30">
      {/* LEFT: Logo & Breadcrumb */}
      <div className="flex items-center gap-4 min-w-0">
        <Link to="/projects" className="flex items-center gap-2 shrink-0">
          <FineLogo size={24} />
          <span className="text-sm font-bold text-white tracking-tight hidden sm:inline-block">
            Fine <span className="text-[#2575fc]">Designer</span>
          </span>
        </Link>

        {/* Breadcrumb: Projects > Boiler System > Screens > 001 - Overview */}
        <nav className="hidden md:flex items-center gap-1.5 text-xs text-slate-400 truncate">
          <Link to="/projects" className="hover:text-slate-200 transition-colors">
            Projects
          </Link>
          <ChevronRight size={12} className="text-slate-600 shrink-0" />
          <span className="hover:text-slate-200 transition-colors cursor-pointer truncate max-w-[120px]">
            {projectName}
          </span>
          <ChevronRight size={12} className="text-slate-600 shrink-0" />
          <span className="hover:text-slate-200 transition-colors cursor-pointer">Screens</span>
          <ChevronRight size={12} className="text-slate-600 shrink-0" />
          <span className="text-slate-200 font-medium truncate max-w-[140px]">{screenName}</span>
        </nav>
      </div>

      {/* CENTER: Screen Selector, History, Zoom & Toolbar Tools */}
      <div className="flex items-center gap-2 overflow-x-auto">
        {/* Screen selector */}
        <div className="w-[155px] shrink-0">
          <Select defaultValue="001 - Overview">
            <SelectTrigger className="h-8 text-xs bg-[#0b1424] border-slate-700/80 text-white font-medium">
              <div className="flex items-center gap-1.5 truncate">
                <Monitor size={13} className="text-blue-400 shrink-0" />
                <SelectValue placeholder="Screen" />
              </div>
            </SelectTrigger>
            <SelectContent className="bg-[#0d1628] border-slate-700 text-xs text-slate-200">
              <SelectItem value="001 - Overview">001 - Overview</SelectItem>
              <SelectItem value="002 - Process">002 - Process</SelectItem>
              <SelectItem value="003 - Alarms">003 - Alarms</SelectItem>
              <SelectItem value="004 - Trends">004 - Trends</SelectItem>
              <SelectItem value="010 - Temperature">010 - Temperature</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Undo / Redo */}
        <div className="flex items-center bg-[#0b1424] border border-slate-700/80 rounded-lg p-0.5 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => toast.info('Hoàn tác')}
            className="h-7 w-7 text-slate-400 hover:text-white"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <Undo2 size={14} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => toast.info('Làm lại')}
            className="h-7 w-7 text-slate-400 hover:text-white"
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
          >
            <Redo2 size={14} />
          </Button>
        </div>

        {/* Zoom Selector */}
        <div className="w-[90px] shrink-0">
          <Select value={String(zoom)} onValueChange={(val) => onZoomChange?.(Number(val))}>
            <SelectTrigger className="h-8 text-xs bg-[#0b1424] border-slate-700/80 text-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-[#0d1628] border-slate-700 text-xs">
              <SelectItem value="50">50%</SelectItem>
              <SelectItem value="75">75%</SelectItem>
              <SelectItem value="100">100%</SelectItem>
              <SelectItem value="125">125%</SelectItem>
              <SelectItem value="150">150%</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Canvas Toolbar Tools Group */}
        <div className="flex items-center bg-[#0b1424] border border-slate-700/80 rounded-lg p-0.5 shrink-0">
          {/* Hand / Pan Tool */}
          <Button
            type="button"
            variant={currentTool === 'pan' ? 'default' : 'ghost'}
            size="icon"
            onClick={() => handleToolSelect('pan')}
            className={`h-7 w-7 ${currentTool === 'pan' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
            title="Pan tool (H)"
            aria-label="Pan tool"
          >
            <Hand size={14} />
          </Button>

          {/* Select Tool */}
          <Button
            type="button"
            variant={currentTool === 'select' ? 'default' : 'ghost'}
            size="icon"
            onClick={() => handleToolSelect('select')}
            className={`h-7 w-7 ${currentTool === 'select' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
            title="Select tool (V)"
            aria-label="Select tool"
          >
            <MousePointer2 size={14} />
          </Button>

          {/* Rectangle Tool */}
          <Button
            type="button"
            variant={currentTool === 'rectangle' ? 'default' : 'ghost'}
            size="icon"
            onClick={() => handleToolSelect('rectangle')}
            className={`h-7 w-7 ${currentTool === 'rectangle' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
            title="Rectangle (R)"
            aria-label="Rectangle"
          >
            <Square size={14} />
          </Button>

          {/* Line Tool */}
          <Button
            type="button"
            variant={currentTool === 'line' ? 'default' : 'ghost'}
            size="icon"
            onClick={() => handleToolSelect('line')}
            className={`h-7 w-7 ${currentTool === 'line' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
            title="Line (L)"
            aria-label="Line"
          >
            <Slash size={14} />
          </Button>

          {/* Text Tool */}
          <Button
            type="button"
            variant={currentTool === 'text' ? 'default' : 'ghost'}
            size="icon"
            onClick={() => handleToolSelect('text')}
            className={`h-7 w-7 ${currentTool === 'text' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
            title="Text (T)"
            aria-label="Text"
          >
            <Type size={14} />
          </Button>

          {/* Image Tool */}
          <Button
            type="button"
            variant={currentTool === 'image' ? 'default' : 'ghost'}
            size="icon"
            onClick={() => handleToolSelect('image')}
            className={`h-7 w-7 ${currentTool === 'image' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
            title="Image (I)"
            aria-label="Image"
          >
            <ImageIcon size={14} />
          </Button>

          {/* Sliders / Properties Tool */}
          <Button
            type="button"
            variant={currentTool === 'sliders' ? 'default' : 'ghost'}
            size="icon"
            onClick={() => handleToolSelect('sliders')}
            className={`h-7 w-7 ${currentTool === 'sliders' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
            title="Widgets & Components"
            aria-label="Widgets & Components"
          >
            <Sliders size={14} />
          </Button>

          {/* Grid / Layout Tool */}
          <Button
            type="button"
            variant={currentTool === 'grid' ? 'default' : 'ghost'}
            size="icon"
            onClick={() => handleToolSelect('grid')}
            className={`h-7 w-7 ${currentTool === 'grid' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
            title="Layouts & Grid"
            aria-label="Layouts & Grid"
          >
            <Grid size={14} />
          </Button>

          {/* Layers Tool */}
          <Button
            type="button"
            variant={currentTool === 'layers' ? 'default' : 'ghost'}
            size="icon"
            onClick={() => handleToolSelect('layers')}
            className={`h-7 w-7 ${currentTool === 'layers' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
            title="Layers"
            aria-label="Layers"
          >
            <Layers size={14} />
          </Button>

          {/* Lock Tool */}
          <Button
            type="button"
            variant={currentTool === 'lock' ? 'default' : 'ghost'}
            size="icon"
            onClick={() => handleToolSelect('lock')}
            className={`h-7 w-7 ${currentTool === 'lock' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
            title="Lock elements"
            aria-label="Lock elements"
          >
            <Lock size={14} />
          </Button>
        </div>
      </div>

      {/* RIGHT: Saved status, Preview & Publish Buttons */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="hidden xl:flex items-center gap-1.5 text-xs text-slate-400">
          <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
          <span>Saved 2 minutes ago</span>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => navigate('/preview/001')}
          className="h-8 gap-1.5 text-xs bg-[#0b1424] border-slate-700/80 text-slate-200 hover:text-white hover:bg-slate-800"
        >
          <Eye size={14} />
          <span>Preview</span>
        </Button>

        <Button
          type="button"
          onClick={handlePublish}
          className="h-8 gap-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-sm shadow-blue-500/20"
        >
          <Send size={13} className="rotate-45" />
          <span>Publish</span>
        </Button>
      </div>
    </header>
  )
}
