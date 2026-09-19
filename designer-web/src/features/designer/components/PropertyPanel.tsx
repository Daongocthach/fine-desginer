import { useState } from 'react'
import { Monitor, Folder, Image as ImageIcon, Check, PanelRightClose } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { NumberInput } from '@/components/ui/number-input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { RESOLUTION_OPTIONS } from '../../screens/screen-defaults'
import { toast } from '@/components/ui/sonner'

interface PropertyPanelProps {
  screenName?: string
  description?: string
  resolution?: string
  backgroundColor?: string
  showGrid?: boolean
  gridSize?: number
  gridColor?: string
  snapToGrid?: boolean
  enableResponsive?: boolean
  onScreenChange?: (key: string, value: string | number | boolean) => void
  onClose?: () => void
}

export default function PropertyPanel({
  screenName = '001 - Overview',
  description = 'Main dashboard for boiler system monitoring and control.',
  resolution = '1920 x 1080 (Full HD)',
  backgroundColor = '#0B1220',
  showGrid = true,
  gridSize = 10,
  gridColor = '#1F2937',
  snapToGrid = true,
  enableResponsive = false,
  onScreenChange,
  onClose,
}: PropertyPanelProps) {
  const [activeTab, setActiveTab] = useState<'design' | 'binding' | 'actions' | 'states'>('design')
  const [name, setName] = useState(screenName)
  const [desc, setDesc] = useState(description)
  const [res, setRes] = useState(resolution)
  const [bg, setBg] = useState(backgroundColor)
  const [fillMode, setFillMode] = useState('Fit')
  const [isGridVisible, setIsGridVisible] = useState(showGrid)
  const [gSize, setGSize] = useState(gridSize)
  const [gColor, setGColor] = useState(gridColor)
  const [isSnap, setIsSnap] = useState(snapToGrid)
  const [isResponsive, setIsResponsive] = useState(enableResponsive)
  const [scaleMode, setScaleMode] = useState('Fit to screen')

  const handleField = (key: string, val: string | number | boolean) => {
    onScreenChange?.(key, val)
  }

  return (
    <aside className="w-72 bg-[#080e1a] border-l border-slate-800/80 flex flex-col h-full select-none shrink-0 z-20 text-xs">
      {/* 1. TOP 4 TABS: Design | Binding | Actions | States */}
      <div className="flex items-center border-b border-slate-800/80 bg-[#09101d] shrink-0 px-1">
        {(
          [
            { id: 'design', label: 'Design' },
            { id: 'binding', label: 'Binding' },
            { id: 'actions', label: 'Actions' },
            { id: 'states', label: 'States' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 py-2.5 text-center font-semibold text-xs transition border-b-2 ${
              activeTab === tab.id
                ? 'border-blue-500 text-blue-400 bg-blue-600/10'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            title="Đóng thanh thuộc tính"
            aria-label="Đóng thanh thuộc tính"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
          >
            <PanelRightClose size={15} aria-hidden="true" />
          </button>
        )}
      </div>

      {activeTab === 'design' ? (
        /* 2. DESIGN PROPERTIES TAB */
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Header Title */}
          <div className="font-bold text-sm text-white tracking-tight">Screen</div>

          {/* Screen Name */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Screen Name</label>
            <Input
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                handleField('screenName', e.target.value)
              }}
              className="h-8 text-xs bg-[#0b1424] border-slate-700/80 text-white font-medium"
            />
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Description</label>
            <Textarea
              value={desc}
              onChange={(e) => {
                setDesc(e.target.value)
                handleField('description', e.target.value)
              }}
              rows={2}
              className="text-xs bg-[#0b1424] border-slate-700/80 text-slate-200 resize-none leading-relaxed"
            />
          </div>

          {/* Resolution */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Resolution</label>
            <Select
              value={res}
              onValueChange={(val) => {
                setRes(val)
                handleField('resolution', val)
              }}
            >
              <SelectTrigger className="h-8 text-xs bg-[#0b1424] border-slate-700/80 text-white">
                <div className="flex items-center gap-1.5">
                  <Monitor size={13} className="text-slate-400" />
                  <SelectValue />
                </div>
              </SelectTrigger>
              <SelectContent className="bg-[#0c1628] border-slate-700 text-xs">
                {RESOLUTION_OPTIONS.map((opt) => (
                  <SelectItem key={opt.label} value={opt.label}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Background */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Background</label>
            <div className="flex items-center gap-2">
              <div style={{ backgroundColor: bg }} className="w-8 h-8 rounded border border-slate-700 shrink-0" />
              <Input
                value={bg}
                onChange={(e) => {
                  setBg(e.target.value)
                  handleField('backgroundColor', e.target.value)
                }}
                className="h-8 text-xs bg-[#0b1424] border-slate-700/80 font-mono text-white flex-1"
              />
              <button
                type="button"
                onClick={() => toast.info('Mở trình chọn bảng màu')}
                className="h-8 w-8 rounded border border-slate-700 bg-[#0b1424] flex items-center justify-center text-slate-400 hover:text-white"
                title="Color palette"
              >
                <ImageIcon size={14} />
              </button>
            </div>
          </div>

          {/* Background Image */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Background Image</label>
            <button
              type="button"
              onClick={() => toast.info('Chọn ảnh nền từ máy tính hoặc thư viện')}
              className="w-full h-8 px-3 rounded border border-slate-700/80 bg-[#0b1424] hover:bg-slate-800/60 flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200 transition"
            >
              <Folder size={14} className="text-slate-400" />
              <span>Choose image...</span>
            </button>
          </div>

          {/* Fill Mode */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Fill Mode</label>
            <Select
              value={fillMode}
              onValueChange={(val) => {
                setFillMode(val)
                handleField('fillMode', val)
              }}
            >
              <SelectTrigger className="h-8 text-xs bg-[#0b1424] border-slate-700/80 text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[#0c1628] border-slate-700 text-xs">
                <SelectItem value="Fit">Fit</SelectItem>
                <SelectItem value="Cover">Cover</SelectItem>
                <SelectItem value="Stretch">Stretch</SelectItem>
                <SelectItem value="Center">Center</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* GRID SETTINGS */}
          <div className="pt-3 border-t border-slate-800/80 space-y-3">
            <div className="font-bold text-xs text-white tracking-tight">Grid Settings</div>

            {/* Show Grid Switch */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300">Show Grid</span>
              <button
                type="button"
                onClick={() => {
                  const next = !isGridVisible
                  setIsGridVisible(next)
                  handleField('showGrid', next)
                }}
                className={`w-9 h-5 rounded-full transition-colors relative p-0.5 ${
                  isGridVisible ? 'bg-blue-600' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full bg-white block transition-transform ${
                    isGridVisible ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Grid Size */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-300">Grid Size</span>
              <div className="w-24">
                <NumberInput
                  value={gSize}
                  min={1}
                  max={100}
                  step={1}
                  unit="px"
                  onValueChange={(val) => {
                    setGSize(val)
                    handleField('gridSize', val)
                  }}
                  className="h-7"
                />
              </div>
            </div>

            {/* Grid Color */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-300">Grid Color</span>
              <div className="flex items-center gap-2">
                <div style={{ backgroundColor: gColor }} className="w-5 h-5 rounded border border-slate-700" />
                <Input
                  value={gColor}
                  onChange={(e) => {
                    setGColor(e.target.value)
                    handleField('gridColor', e.target.value)
                  }}
                  className="h-7 w-20 text-xs bg-[#0b1424] border-slate-700 font-mono text-white px-1.5"
                />
              </div>
            </div>

            {/* Snap to Grid Switch */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300">Snap to Grid</span>
              <button
                type="button"
                onClick={() => {
                  const next = !isSnap
                  setIsSnap(next)
                  handleField('snapToGrid', next)
                }}
                className={`w-9 h-5 rounded-full transition-colors relative p-0.5 ${
                  isSnap ? 'bg-blue-600' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full bg-white block transition-transform ${
                    isSnap ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* RESPONSIVE */}
          <div className="pt-3 border-t border-slate-800/80 space-y-3">
            <div className="font-bold text-xs text-white tracking-tight">Responsive</div>

            {/* Enable Responsive Switch */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300">Enable Responsive</span>
              <button
                type="button"
                onClick={() => {
                  const next = !isResponsive
                  setIsResponsive(next)
                  handleField('enableResponsive', next)
                }}
                className={`w-9 h-5 rounded-full transition-colors relative p-0.5 ${
                  isResponsive ? 'bg-blue-600' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full bg-white block transition-transform ${
                    isResponsive ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Base Resolution */}
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-300">Base Resolution</span>
              <span className="text-slate-400 font-mono">1920 × 1080</span>
            </div>

            {/* Scale Mode */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Scale Mode</label>
              <Select
                value={scaleMode}
                onValueChange={(val) => {
                  setScaleMode(val)
                  handleField('scaleMode', val)
                }}
              >
                <SelectTrigger className="h-8 text-xs bg-[#0b1424] border-slate-700/80 text-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#0c1628] border-slate-700 text-xs">
                  <SelectItem value="Fit to screen">Fit to screen</SelectItem>
                  <SelectItem value="Scale width">Scale width</SelectItem>
                  <SelectItem value="Scale height">Scale height</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      ) : activeTab === 'binding' ? (
        /* Binding Tab */
        <div className="p-4 text-xs text-slate-400 space-y-3">
          <div className="font-bold text-sm text-white">Tag Data Binding</div>
          <p>Liên kết các thuộc tính màn hình và biến trạng thái toàn cục với PLC/OPC Tags.</p>
          <div className="p-3 rounded-lg bg-[#0b1424] border border-slate-800 space-y-1">
            <span className="font-semibold text-slate-200">Global Tags</span>
            <p className="text-[11px] text-slate-500">Chưa có liên kết tag nào cho màn hình này.</p>
          </div>
        </div>
      ) : activeTab === 'actions' ? (
        /* Actions Tab */
        <div className="p-4 text-xs text-slate-400 space-y-3">
          <div className="font-bold text-sm text-white">Screen Events & Actions</div>
          <p>Cấu hình kịch bản khi mở màn hình (onLoad), thoát (onUnload), hoặc bấm phím tắt.</p>
          <div className="p-3 rounded-lg bg-[#0b1424] border border-slate-800 space-y-1">
            <span className="font-semibold text-slate-200">onScreenLoad</span>
            <p className="text-[11px] text-slate-500">Kích hoạt làm mới dữ liệu chu kỳ 500ms.</p>
          </div>
        </div>
      ) : (
        /* States Tab */
        <div className="p-4 text-xs text-slate-400 space-y-3">
          <div className="font-bold text-sm text-white">Screen Visual States</div>
          <p>Quản lý các trạng thái hiển thị (Default, High Alarm Mode, Night Theme).</p>
          <div className="p-2.5 rounded bg-[#0b1424] border border-blue-500/50 flex items-center justify-between text-white font-medium">
            <span>Normal Operation</span>
            <Check size={14} className="text-blue-400" />
          </div>
        </div>
      )}
    </aside>
  )
}
