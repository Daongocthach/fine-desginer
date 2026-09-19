import { useState } from 'react'
import { Flame, Maximize2, Minimize2, CheckCircle2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'

interface ScadaFurnacePreviewProps {
  screenTitle?: string
  scaleMode?: 'fit' | '100' | '75' | '50'
  onScaleChange?: (scale: 'fit' | '100' | '75' | '50') => void
  showControls?: boolean
  className?: string
}

export default function ScadaFurnacePreview({
  screenTitle = '002 - Process',
  scaleMode = 'fit',
  onScaleChange,
  showControls = true,
  className = '',
}: ScadaFurnacePreviewProps) {
  const [currentScale, setCurrentScale] = useState<'fit' | '100' | '75' | '50'>(scaleMode)
  const [isFullscreen, setIsFullscreen] = useState(false)

  const handleScaleSelect = (val: 'fit' | '100' | '75' | '50') => {
    setCurrentScale(val)
    onScaleChange?.(val)
  }

  const getZoomClass = () => {
    switch (currentScale) {
      case '100':
        return 'scale-100'
      case '75':
        return 'scale-75'
      case '50':
        return 'scale-50'
      default:
        return 'scale-100'
    }
  }

  return (
    <div
      className={`flex flex-col rounded-xl overflow-hidden border border-slate-200 bg-slate-50 dark:border-slate-800/90 dark:bg-[#080f1a] ${className}`}
    >
      {/* Top control bar inside Preview */}
      {showControls && (
        <div className="flex items-center justify-between px-3.5 py-2 bg-white border-b border-slate-200 text-xs shrink-0 dark:bg-[#0b1424] dark:border-slate-800/80">
          <span className="font-semibold text-slate-800 dark:text-slate-300">Preview</span>
          <div className="flex items-center gap-2">
            <div className="w-[125px]">
              <Select
                value={currentScale}
                onValueChange={(val) => handleScaleSelect(val as 'fit' | '100' | '75' | '50')}
              >
                <SelectTrigger className="h-7 text-[11px] bg-white border-slate-200 text-slate-800 dark:bg-[#080e1a] dark:border-slate-700/80 dark:text-slate-200">
                  <SelectValue placeholder="Fit to screen" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fit">Fit to screen</SelectItem>
                  <SelectItem value="100">100%</SelectItem>
                  <SelectItem value="75">75%</SelectItem>
                  <SelectItem value="50">50%</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              onClick={() => setIsFullscreen(true)}
              title="Fullscreen Preview"
              aria-label="Fullscreen Preview"
            >
              <Maximize2 size={14} />
            </Button>
          </div>
        </div>
      )}

      {/* Graphical SCADA Screen Container */}
      <div className="relative w-full aspect-[16/9] min-h-[220px] bg-[#070c16] overflow-hidden flex items-center justify-center p-3 select-none">
        <div
          className={`relative w-full h-full max-w-[800px] max-h-[450px] transition-transform duration-200 flex flex-col justify-between ${getZoomClass()}`}
        >
          {/* Header Bar inside SCADA screen */}
          <div className="flex items-center justify-between z-10">
            <div className="flex items-center gap-2.5">
              <div className="w-6 h-6 rounded bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
                <Flame size={14} className="text-orange-400" />
              </div>
              <div>
                <div className="text-xs font-bold tracking-wide text-white leading-none">FURNACE W1</div>
                <div className="text-[9px] font-medium tracking-wider text-slate-400 mt-0.5 uppercase">
                  PROCESS OVERVIEW
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10px] text-slate-400 font-mono">Sep 17, 2026 10:24:36</span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-semibold text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                RUNNING
              </span>
            </div>
          </div>

          {/* Plant Graphics: Furnace, Tanks, Pipes & Gauges */}
          <div className="relative flex-1 my-1 flex items-center justify-center">
            {/* SVG Industrial Diagram */}
            <svg
              viewBox="0 0 700 320"
              className="w-full h-full filter drop-shadow-[0_4px_16px_rgba(0,0,0,0.6)]"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                {/* Fire Glow Gradient */}
                <linearGradient id="fireGrad" x1="0%" y1="100%" x2="0%" y2="0%">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity="0.9" />
                  <stop offset="50%" stopColor="#f97316" stopOpacity="0.95" />
                  <stop offset="90%" stopColor="#fef08a" stopOpacity="1" />
                </linearGradient>
                {/* Metallic Chamber Gradient */}
                <linearGradient id="metalChamber" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#2a3547" />
                  <stop offset="50%" stopColor="#1e2738" />
                  <stop offset="100%" stopColor="#151c2a" />
                </linearGradient>
                {/* Tank Metallic Gradient */}
                <linearGradient id="tankGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#2e3d54" />
                  <stop offset="35%" stopColor="#4f6587" />
                  <stop offset="65%" stopColor="#3b4d6a" />
                  <stop offset="100%" stopColor="#1f2a3c" />
                </linearGradient>
                {/* Pipe Metallic Gradient */}
                <linearGradient id="pipeGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#526585" />
                  <stop offset="50%" stopColor="#8196b8" />
                  <stop offset="100%" stopColor="#37455d" />
                </linearGradient>
                <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="4" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
              </defs>

              {/* Background Grid Lines */}
              <g stroke="#1a2538" strokeWidth="0.5" opacity="0.3">
                <line x1="0" y1="80" x2="700" y2="80" />
                <line x1="0" y1="160" x2="700" y2="160" />
                <line x1="0" y1="240" x2="700" y2="240" />
                <line x1="175" y1="0" x2="175" y2="320" />
                <line x1="350" y1="0" x2="350" y2="320" />
                <line x1="525" y1="0" x2="525" y2="320" />
              </g>

              {/* Pipes Network */}
              {/* Overhead Chimney 1 */}
              <rect x="250" y="30" width="16" height="70" rx="3" fill="url(#pipeGrad)" stroke="#1a2233" />
              {/* Overhead Chimney 2 */}
              <rect x="274" y="25" width="16" height="75" rx="3" fill="url(#pipeGrad)" stroke="#1a2233" />

              {/* Connecting Top Pipe to Tanks */}
              <path
                d="M 285 50 H 580 V 100"
                fill="none"
                stroke="url(#pipeGrad)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M 450 50 V 100"
                fill="none"
                stroke="url(#pipeGrad)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M 515 50 V 100"
                fill="none"
                stroke="url(#pipeGrad)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Bottom Conveyor/Piping */}
              <rect x="120" y="250" width="560" height="12" rx="4" fill="url(#pipeGrad)" stroke="#101726" />
              {/* Support legs */}
              <rect x="200" y="262" width="12" height="30" fill="#222d40" />
              <rect x="360" y="262" width="12" height="30" fill="#222d40" />
              <rect x="520" y="262" width="12" height="30" fill="#222d40" />
              <rect x="640" y="262" width="12" height="30" fill="#222d40" />

              {/* Indicator green LEDs along lower conveyor */}
              <circle cx="210" cy="256" r="3.5" fill="#22c55e" filter="url(#glow)" />
              <circle cx="280" cy="256" r="3.5" fill="#22c55e" filter="url(#glow)" />
              <circle cx="350" cy="256" r="3.5" fill="#22c55e" filter="url(#glow)" />
              <circle cx="420" cy="256" r="3.5" fill="#22c55e" filter="url(#glow)" />
              <circle cx="490" cy="256" r="3.5" fill="#22c55e" filter="url(#glow)" />
              <circle cx="560" cy="256" r="3.5" fill="#22c55e" filter="url(#glow)" />
              <circle cx="630" cy="256" r="3.5" fill="#22c55e" filter="url(#glow)" />

              {/* Left Auxiliary Tank / Heat Exchanger */}
              <g transform="translate(145, 120)">
                <rect
                  x="0"
                  y="0"
                  width="36"
                  height="110"
                  rx="18"
                  fill="url(#tankGrad)"
                  stroke="#1b2434"
                  strokeWidth="1.5"
                />
                <rect x="4" y="25" width="28" height="6" rx="2" fill="#1b2434" opacity="0.6" />
                <rect x="4" y="80" width="28" height="6" rx="2" fill="#1b2434" opacity="0.6" />
                <circle cx="18" cy="55" r="4" fill="#38bdf8" filter="url(#glow)" />
              </g>

              {/* MAIN INDUSTRIAL FURNACE CHAMBER */}
              <g transform="translate(195, 90)">
                {/* Furnace Outer Shell */}
                <rect
                  x="0"
                  y="0"
                  width="180"
                  height="150"
                  rx="16"
                  fill="url(#metalChamber)"
                  stroke="#384964"
                  strokeWidth="2"
                />
                {/* Top Ribs / Rivets */}
                <rect x="15" y="10" width="150" height="8" rx="3" fill="#192333" stroke="#2c3a50" />
                <circle cx="30" cy="14" r="2" fill="#526585" />
                <circle cx="90" cy="14" r="2" fill="#526585" />
                <circle cx="150" cy="14" r="2" fill="#526585" />

                {/* Furnace Hatch / Window Opening */}
                <rect x="20" y="65" width="140" height="65" rx="8" fill="#111827" stroke="#475569" strokeWidth="2.5" />
                {/* Hot Flame Chamber */}
                <rect
                  x="24"
                  y="69"
                  width="132"
                  height="57"
                  rx="6"
                  fill="url(#fireGrad)"
                  filter="url(#glow)"
                  opacity="0.95"
                />
                {/* Internal Flame Tongue Highlights */}
                <path
                  d="M 35 120 Q 55 80, 75 105 T 115 85 T 145 120 Z"
                  fill="#ffedd5"
                  opacity="0.8"
                  filter="url(#glow)"
                />
              </g>

              {/* THREE STORAGE TANKS: T-101, T-102, T-103 */}
              {/* Tank 1: T-101 */}
              <g transform="translate(430, 95)">
                <text x="24" y="-8" fill="#94a3b8" fontSize="10" fontWeight="bold" textAnchor="middle">
                  T-101
                </text>
                <rect
                  x="0"
                  y="0"
                  width="48"
                  height="135"
                  rx="24"
                  fill="url(#tankGrad)"
                  stroke="#1c273a"
                  strokeWidth="1.5"
                />
                <rect x="6" y="25" width="36" height="4" fill="#172030" />
                <rect x="6" y="105" width="36" height="4" fill="#172030" />
              </g>

              {/* Tank 2: T-102 */}
              <g transform="translate(495, 95)">
                <text x="24" y="-8" fill="#94a3b8" fontSize="10" fontWeight="bold" textAnchor="middle">
                  T-102
                </text>
                <rect
                  x="0"
                  y="0"
                  width="48"
                  height="135"
                  rx="24"
                  fill="url(#tankGrad)"
                  stroke="#1c273a"
                  strokeWidth="1.5"
                />
                <rect x="6" y="25" width="36" height="4" fill="#172030" />
                <rect x="6" y="105" width="36" height="4" fill="#172030" />
              </g>

              {/* Tank 3: T-103 */}
              <g transform="translate(560, 95)">
                <text x="24" y="-8" fill="#94a3b8" fontSize="10" fontWeight="bold" textAnchor="middle">
                  T-103
                </text>
                <rect
                  x="0"
                  y="0"
                  width="48"
                  height="135"
                  rx="24"
                  fill="url(#tankGrad)"
                  stroke="#1c273a"
                  strokeWidth="1.5"
                />
                <rect x="6" y="25" width="36" height="4" fill="#172030" />
                <rect x="6" y="105" width="36" height="4" fill="#172030" />
              </g>
            </svg>

            {/* Overlaid Data Cards on the SCADA Screen (Left Side) */}
            <div className="absolute left-2 top-2 space-y-2 pointer-events-none">
              {/* Temperature Card */}
              <div className="bg-[#0b1324]/85 backdrop-blur border border-slate-700/60 rounded-lg p-1.5 w-24 text-[10px] shadow-lg">
                <div className="text-[9px] font-semibold text-slate-400">Temperature</div>
                <div className="flex items-baseline justify-between mt-0.5">
                  <span className="text-slate-400 font-mono text-[8px]">PV</span>
                  <span className="font-bold text-emerald-400">850 °C</span>
                </div>
                <div className="flex items-baseline justify-between text-[8px] text-slate-400 font-mono">
                  <span>SP</span>
                  <span>850 °C</span>
                </div>
                <div className="flex items-baseline justify-between text-[8px] text-slate-400 font-mono">
                  <span>OUT</span>
                  <span className="text-blue-400">62 %</span>
                </div>
              </div>

              {/* Pressure Card */}
              <div className="bg-[#0b1324]/85 backdrop-blur border border-slate-700/60 rounded-lg p-1.5 w-24 text-[10px] shadow-lg">
                <div className="text-[9px] font-semibold text-slate-400">Pressure</div>
                <div className="flex items-baseline justify-between mt-0.5">
                  <span className="text-slate-400 font-mono text-[8px]">PV</span>
                  <span className="font-bold text-amber-400">1.2 bar</span>
                </div>
                <div className="flex items-baseline justify-between text-[8px] text-slate-400 font-mono">
                  <span>SP</span>
                  <span>1.5 bar</span>
                </div>
                <div className="flex items-baseline justify-between text-[8px] text-slate-400 font-mono">
                  <span>OUT</span>
                  <span className="text-blue-400">45 %</span>
                </div>
              </div>
            </div>

            {/* Overlaid Flow Rate Card (Right Side) */}
            <div className="absolute right-2 top-2 pointer-events-none">
              <div className="bg-[#0b1324]/85 backdrop-blur border border-slate-700/60 rounded-lg p-1.5 w-24 text-[10px] shadow-lg">
                <div className="text-[9px] font-semibold text-slate-400">Flow Rate</div>
                <div className="flex items-baseline justify-between mt-0.5">
                  <span className="text-slate-400 font-mono text-[8px]">PV</span>
                  <span className="font-bold text-emerald-400">120 m³/h</span>
                </div>
                <div className="flex items-baseline justify-between text-[8px] text-slate-400 font-mono">
                  <span>SP</span>
                  <span>120 m³/h</span>
                </div>
                <div className="flex items-baseline justify-between text-[8px] text-slate-400 font-mono">
                  <span>OUT</span>
                  <span className="text-blue-400">68 %</span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Screen Status Bar */}
          <div className="flex items-center justify-between px-1 text-[9px] text-slate-500 font-mono z-10">
            <span>Fine SCADA Runtime v2.4</span>
            <span className="text-emerald-400/90 flex items-center gap-1">
              <CheckCircle2 size={10} /> All Systems Nominal
            </span>
          </div>
        </div>
      </div>

      {/* Fullscreen Preview Modal */}
      <Dialog open={isFullscreen} onOpenChange={setIsFullscreen}>
        <DialogContent className="max-w-5xl border-border bg-popover p-6 text-popover-foreground">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between text-base">
              <span>Preview: {screenTitle}</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsFullscreen(false)}
                className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <Minimize2 size={14} /> Thu nhỏ
              </Button>
            </DialogTitle>
          </DialogHeader>
          <div className="mt-4 w-full aspect-[16/9] bg-muted/30 rounded-xl overflow-hidden border border-border flex items-center justify-center p-6">
            <ScadaFurnacePreview
              screenTitle={screenTitle}
              scaleMode="100"
              showControls={false}
              className="w-full h-full border-0"
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
