import { useState } from 'react'
import { Folder, Check, PanelRightClose } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { NumberInput } from '@/components/ui/number-input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from '@/components/ui/sonner'

function toHexColor(color?: string, fallback = '#0b1220'): string {
  if (!color) return fallback
  const trimmed = color.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase()
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`.toLowerCase()
  }
  return fallback
}

interface PropertyPanelProps {
  screenName?: string
  description?: string
  backgroundColor?: string
  showGrid?: boolean
  gridSize?: number
  gridColor?: string
  snapToGrid?: boolean
  enableResponsive?: boolean
  onScreenChange?: (key: string, value: string | number | boolean) => void
  onClose?: () => void
  embedded?: boolean
}

export default function PropertyPanel({
  screenName = '001 - Overview',
  description = 'Main dashboard for boiler system monitoring and control.',
  backgroundColor = '#0B1220',
  showGrid = true,
  gridSize = 10,
  gridColor = '#1F2937',
  snapToGrid = true,
  enableResponsive = false,
  onScreenChange,
  onClose,
  embedded = false,
}: PropertyPanelProps) {
  const [activeTab, setActiveTab] = useState<'design' | 'binding' | 'actions' | 'states'>('design')
  const [fillMode, setFillMode] = useState('Fit')
  const [isResponsive, setIsResponsive] = useState(enableResponsive)
  const [scaleMode, setScaleMode] = useState('Fit to screen')

  const handleField = (key: string, val: string | number | boolean) => {
    onScreenChange?.(key, val)
  }

  return (
    <aside className="w-72 bg-white border-l border-slate-200 text-slate-800 shadow-xs dark:bg-[#080e1a] dark:border-slate-800/80 dark:text-slate-200 flex flex-col h-full select-none shrink-0 z-20 text-xs">
      {/* 1. TOP 4 TABS: Design | Binding | Actions | States */}
      {!embedded && (
        <div className="flex items-center border-b border-slate-200 bg-slate-50 shrink-0 px-1 dark:border-slate-800/80 dark:bg-[#09101d]">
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
                  ? 'border-blue-600 text-blue-600 bg-blue-50 dark:border-blue-500 dark:text-blue-400 dark:bg-blue-600/10'
                  : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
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
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <PanelRightClose size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {activeTab === 'design' ? (
        /* 2. DESIGN PROPERTIES TAB */
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Header Title */}
          <div className="font-bold text-sm text-slate-900 dark:text-white tracking-tight">Screen</div>

          {/* Screen Name */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Screen Name</label>
            <Input
              value={screenName}
              onChange={(e) => {
                handleField('screenName', e.target.value)
              }}
              className="h-8 text-xs bg-white border-slate-200 text-slate-900 font-medium dark:bg-[#0b1424] dark:border-slate-700/80 dark:text-white"
            />
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Description</label>
            <Textarea
              value={description}
              onChange={(e) => {
                handleField('description', e.target.value)
              }}
              rows={2}
              className="text-xs bg-white border-slate-200 text-slate-900 resize-none leading-relaxed dark:bg-[#0b1424] dark:border-slate-700/80 dark:text-slate-200"
            />
          </div>

          {/* Background */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Background</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={toHexColor(backgroundColor, '#0b1220')}
                onChange={(e) => {
                  handleField('backgroundColor', e.target.value)
                }}
                className="h-8 w-9 cursor-pointer rounded border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-[#0b1424]"
                aria-label="Chọn màu nền"
              />
              <Input
                value={backgroundColor}
                onChange={(e) => {
                  handleField('backgroundColor', e.target.value)
                }}
                className="h-8 flex-1 border-slate-200 bg-white font-mono text-xs text-slate-900 dark:border-slate-700/80 dark:bg-[#0b1424] dark:text-white"
                placeholder="#0B1220"
                aria-label="Mã màu nền"
              />
            </div>
          </div>

          {/* Background Image */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Background Image</label>
            <button
              type="button"
              onClick={() => toast.info('Chọn ảnh nền từ máy tính hoặc thư viện')}
              className="w-full h-8 px-3 rounded border border-slate-200 bg-white hover:bg-slate-50 flex items-center gap-2 text-xs text-slate-600 hover:text-slate-900 transition dark:border-slate-700/80 dark:bg-[#0b1424] dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200"
            >
              <Folder size={14} className="text-slate-500 dark:text-slate-400" />
              <span>Choose image...</span>
            </button>
          </div>

          {/* Fill Mode */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Fill Mode</label>
            <Select
              value={fillMode}
              onValueChange={(val) => {
                setFillMode(val)
                handleField('fillMode', val)
              }}
            >
              <SelectTrigger className="h-8 text-xs bg-white border-slate-200 text-slate-900 dark:bg-[#0b1424] dark:border-slate-700/80 dark:text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="text-xs">
                <SelectItem value="Fit">Fit</SelectItem>
                <SelectItem value="Cover">Cover</SelectItem>
                <SelectItem value="Stretch">Stretch</SelectItem>
                <SelectItem value="Center">Center</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* GRID SETTINGS */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 space-y-3">
            <div className="font-bold text-xs text-slate-900 dark:text-white tracking-tight">Grid Settings</div>

            {/* Show Grid Switch */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-700 dark:text-slate-300">Show Grid</span>
              <button
                type="button"
                onClick={() => {
                  handleField('showGrid', !showGrid)
                }}
                className={`w-9 h-5 rounded-full transition-colors relative p-0.5 ${
                  showGrid ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full bg-white block transition-transform ${
                    showGrid ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Grid Size */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-700 dark:text-slate-300">Grid Size</span>
              <div className="w-24">
                <NumberInput
                  value={gridSize}
                  min={1}
                  max={100}
                  step={1}
                  unit="px"
                  onValueChange={(val) => {
                    handleField('gridSize', val)
                  }}
                  className="h-7"
                />
              </div>
            </div>

            {/* Grid Color */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-700 dark:text-slate-300">Grid Color</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={toHexColor(gridColor, '#1f2937')}
                  onChange={(e) => {
                    handleField('gridColor', e.target.value)
                  }}
                  className="h-7 w-8 cursor-pointer rounded border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-[#0b1424]"
                  aria-label="Chọn màu lưới"
                />
                <Input
                  value={gridColor}
                  onChange={(e) => {
                    handleField('gridColor', e.target.value)
                  }}
                  className="h-7 w-20 text-xs bg-white border-slate-200 font-mono text-slate-900 px-1.5 dark:bg-[#0b1424] dark:border-slate-700 dark:text-white"
                  aria-label="Mã màu lưới"
                />
              </div>
            </div>

            {/* Snap to Grid Switch */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-700 dark:text-slate-300">Snap to Grid</span>
              <button
                type="button"
                onClick={() => {
                  handleField('snapToGrid', !snapToGrid)
                }}
                className={`w-9 h-5 rounded-full transition-colors relative p-0.5 ${
                  snapToGrid ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full bg-white block transition-transform ${
                    snapToGrid ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* RESPONSIVE */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 space-y-3">
            <div className="font-bold text-xs text-slate-900 dark:text-white tracking-tight">Responsive</div>

            {/* Enable Responsive Switch */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-700 dark:text-slate-300">Enable Responsive</span>
              <button
                type="button"
                onClick={() => {
                  const next = !isResponsive
                  setIsResponsive(next)
                  handleField('enableResponsive', next)
                }}
                className={`w-9 h-5 rounded-full transition-colors relative p-0.5 ${
                  isResponsive ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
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
              <span className="text-slate-700 dark:text-slate-300">Base Resolution</span>
              <span className="text-slate-500 dark:text-slate-400 font-mono">1920 × 1080</span>
            </div>

            {/* Scale Mode */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Scale Mode</label>
              <Select
                value={scaleMode}
                onValueChange={(val) => {
                  setScaleMode(val)
                  handleField('scaleMode', val)
                }}
              >
                <SelectTrigger className="h-8 text-xs bg-white border-slate-200 text-slate-900 dark:bg-[#0b1424] dark:border-slate-700/80 dark:text-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="text-xs">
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
        <div className="p-4 text-xs text-slate-600 dark:text-slate-400 space-y-3">
          <div className="font-bold text-sm text-slate-900 dark:text-white">Tag Data Binding</div>
          <p>Liên kết các thuộc tính màn hình và biến trạng thái toàn cục với PLC/OPC Tags.</p>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1 dark:bg-[#0b1424] dark:border-slate-800">
            <span className="font-semibold text-slate-800 dark:text-slate-200">Global Tags</span>
            <p className="text-[11px] text-slate-500">Chưa có liên kết tag nào cho màn hình này.</p>
          </div>
        </div>
      ) : activeTab === 'actions' ? (
        /* Actions Tab */
        <div className="p-4 text-xs text-slate-600 dark:text-slate-400 space-y-3">
          <div className="font-bold text-sm text-slate-900 dark:text-white">Screen Events & Actions</div>
          <p>Cấu hình kịch bản khi mở màn hình (onLoad), thoát (onUnload), hoặc bấm phím tắt.</p>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1 dark:bg-[#0b1424] dark:border-slate-800">
            <span className="font-semibold text-slate-800 dark:text-slate-200">onScreenLoad</span>
            <p className="text-[11px] text-slate-500">Kích hoạt làm mới dữ liệu chu kỳ 500ms.</p>
          </div>
        </div>
      ) : (
        /* States Tab */
        <div className="p-4 text-xs text-slate-600 dark:text-slate-400 space-y-3">
          <div className="font-bold text-sm text-slate-900 dark:text-white">Screen Visual States</div>
          <p>Quản lý các trạng thái hiển thị (Default, High Alarm Mode, Night Theme).</p>
          <div className="p-2.5 rounded bg-blue-50/70 border border-blue-200 flex items-center justify-between text-slate-900 font-medium dark:bg-[#0b1424] dark:border-blue-500/50 dark:text-white">
            <span>Normal Operation</span>
            <Check size={14} className="text-blue-600 dark:text-blue-400" />
          </div>
        </div>
      )}
    </aside>
  )
}
