import { useState } from 'react'
import { Maximize2, Minus, Plus, Map, Grid as GridIcon, Magnet, Tv } from 'lucide-react'
import BoilerSystemHmiCanvas from './BoilerSystemHmiCanvas'
import { Button } from '@/components/ui/button'

interface DesignerCanvasProps {
  screenName?: string
  backgroundColor?: string
  showGrid?: boolean
  gridSize?: number
  gridColor?: string
  zoom?: number
  onZoomChange?: (zoom: number) => void
}

export default function DesignerCanvas({
  screenName = '001 - Overview',
  backgroundColor = '#0B1220',
  showGrid = true,
  gridSize = 10,
  gridColor = '#1F2937',
  zoom = 100,
  onZoomChange,
}: DesignerCanvasProps) {
  const [currentZoom, setCurrentZoom] = useState(zoom)

  const handleZoomIn = () => {
    const next = Math.min(200, currentZoom + 10)
    setCurrentZoom(next)
    onZoomChange?.(next)
  }

  const handleZoomOut = () => {
    const next = Math.max(25, currentZoom - 10)
    setCurrentZoom(next)
    onZoomChange?.(next)
  }

  // Generate ruler tick marks
  const horizontalTicks = [0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200]
  const verticalTicks = [0, 100, 200, 300, 400, 500, 600, 700, 800]

  return (
    <div className="flex-1 flex flex-col h-full bg-[#050912] overflow-hidden select-none relative">
      {/* 1. HORIZONTAL PIXEL RULER */}
      <div className="h-5 bg-[#080e1a] border-b border-slate-800/90 flex items-end pl-5 relative shrink-0 overflow-hidden text-[9px] font-mono text-slate-500">
        <div className="w-5 h-full bg-[#080e1a] border-r border-slate-800 absolute left-0 top-0 z-10" />
        <div className="flex w-full items-end">
          {horizontalTicks.map((val) => (
            <div key={val} className="w-[100px] shrink-0 border-l border-slate-700/80 h-3 pl-1 flex items-end">
              <span>{val}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 2. CENTER AREA WITH VERTICAL RULER + CANVAS SCROLLPORT */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Vertical Pixel Ruler */}
        <div className="w-5 bg-[#080e1a] border-r border-slate-800/90 flex flex-col items-center pt-2 shrink-0 select-none text-[8px] font-mono text-slate-500 overflow-hidden">
          {verticalTicks.map((val) => (
            <div key={val} className="h-[100px] shrink-0 border-t border-slate-700/80 w-full pt-1 text-center">
              <span className="-rotate-90 block">{val}</span>
            </div>
          ))}
        </div>

        {/* Scrollable Canvas Workspace */}
        <div className="flex-1 overflow-auto p-8 flex items-center justify-center bg-[#060a14] relative">
          <div
            style={{ transform: `scale(${currentZoom / 100})`, transformOrigin: 'center center' }}
            className="transition-transform duration-100 ease-out"
          >
            <BoilerSystemHmiCanvas
              screenName={screenName}
              backgroundColor={backgroundColor}
              showGrid={showGrid}
              gridSize={gridSize}
              gridColor={gridColor}
            />
          </div>
        </div>
      </div>

      {/* 3. BOTTOM CANVAS STATUS BAR */}
      <div className="h-8 bg-[#080e1a] border-t border-slate-800/90 px-4 flex items-center justify-between text-[11px] text-slate-400 shrink-0 z-20">
        {/* Left indicators */}
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5 text-slate-300">
            <Tv size={13} className="text-slate-500" />
            <span>Screen: 1920 × 1080</span>
          </span>

          <span className="flex items-center gap-1.5 text-slate-400 border-l border-slate-800 pl-4">
            <GridIcon size={12} className="text-slate-500" />
            <span>Grid: {gridSize}</span>
          </span>

          <span className="flex items-center gap-1.5 text-slate-400 border-l border-slate-800 pl-4">
            <Magnet size={12} className="text-blue-400" />
            <span>Snap: On</span>
          </span>
        </div>

        {/* Right zoom & navigation controls */}
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-slate-400 hover:text-white"
            title="Mini map"
            aria-label="Mini map"
          >
            <Map size={13} />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-slate-400 hover:text-white"
            title="Fullscreen"
            aria-label="Fullscreen"
          >
            <Maximize2 size={13} />
          </Button>

          <div className="flex items-center gap-1 bg-[#0b1324] border border-slate-800 rounded px-1.5 py-0.5">
            <button
              type="button"
              onClick={handleZoomOut}
              className="text-slate-400 hover:text-white p-0.5"
              title="Zoom out"
              aria-label="Zoom out"
            >
              <Minus size={12} />
            </button>
            <span className="font-mono text-[10px] text-slate-200 w-9 text-center font-semibold">{currentZoom}%</span>
            <button
              type="button"
              onClick={handleZoomIn}
              className="text-slate-400 hover:text-white p-0.5"
              title="Zoom in"
              aria-label="Zoom in"
            >
              <Plus size={12} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
