import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Folder, Check, PanelRightClose, Monitor, Tablet, Smartphone } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { NumberInput } from '@/components/ui/number-input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from '@/components/ui/sonner'
import { RESOLUTION_OPTIONS } from '@/features/screens/screen-defaults'

function toHexColor(color?: string, fallback = '#ffffff'): string {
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
  screenWidth?: number
  screenHeight?: number
  showGrid?: boolean
  gridSize?: number
  gridColor?: string
  snapToGrid?: boolean
  onScreenChange?: (key: string, value: string | number | boolean) => void
  onClose?: () => void
  embedded?: boolean
}

export default function PropertyPanel({
  screenName = '001 - Overview',
  description = 'Main dashboard for boiler system monitoring and control.',
  backgroundColor = '#ffffff',
  screenWidth = 1920,
  screenHeight = 1080,
  showGrid = true,
  gridSize = 10,
  gridColor = '#94a3b8',
  snapToGrid = true,
  onScreenChange,
  onClose,
  embedded = false,
}: PropertyPanelProps) {
  const { t } = useTranslation()
  const [activeTab, setActiveTab] = useState<'design' | 'binding' | 'actions' | 'states'>('design')
  const [fillMode, setFillMode] = useState('Fit')

  const handleField = (key: string, val: string | number | boolean) => {
    onScreenChange?.(key, val)
  }

  return (
    <aside className="w-full bg-white border-l border-slate-200 text-slate-800 shadow-xs dark:bg-[#080e1a] dark:border-slate-800/80 dark:text-slate-200 flex flex-col h-full select-none shrink-0 z-20 text-xs">
      {/* 1. TOP 4 TABS: Design | Binding | Actions | States */}
      {!embedded && (
        <div className="flex items-center border-b border-slate-200 bg-slate-50 shrink-0 px-1 dark:border-slate-800/80 dark:bg-[#09101d]">
          {(
            [
              { id: 'design', label: t('designer.properties.design', 'Thiết kế') },
              { id: 'binding', label: t('designer.properties.binding', 'Liên kết biến') },
              { id: 'actions', label: t('designer.properties.actions', 'Hành động') },
              { id: 'states', label: t('designer.properties.states', 'Trạng thái') },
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
              title={t('designer.properties.close', 'Đóng thanh thuộc tính')}
              aria-label={t('designer.properties.close', 'Đóng thanh thuộc tính')}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <PanelRightClose size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {activeTab === 'design' ? (
        /* 2. DESIGN PROPERTIES TAB */
        <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-4 pb-8 sm:pb-10 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))]">
          {/* Header Title */}
          <div className="font-bold text-sm text-slate-900 dark:text-white tracking-tight">
            {t('designer.properties.screen', 'Màn hình')}
          </div>

          {/* Screen Name */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('designer.properties.screenName', 'Tên màn hình')}
            </label>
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
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('designer.properties.description', 'Mô tả')}
            </label>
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
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('designer.properties.background', 'Màu nền')}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={toHexColor(backgroundColor, '#ffffff')}
                onChange={(e) => {
                  handleField('backgroundColor', e.target.value)
                }}
                className="h-8 w-9 cursor-pointer rounded border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-[#0b1424]"
                aria-label={t('designer.properties.background', 'Màu nền')}
              />
              <Input
                value={backgroundColor}
                onChange={(e) => {
                  handleField('backgroundColor', e.target.value)
                }}
                className="h-8 flex-1 border-slate-200 bg-white font-mono text-xs text-slate-900 dark:border-slate-700/80 dark:bg-[#0b1424] dark:text-white"
                placeholder="#ffffff"
                aria-label={t('designer.properties.background', 'Màu nền')}
              />
            </div>
          </div>

          {/* Background Image */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('designer.properties.backgroundImage', 'Ảnh nền')}
            </label>
            <button
              type="button"
              onClick={() =>
                toast.info(t('designer.properties.chooseImageHint', 'Chọn ảnh nền từ máy tính hoặc thư viện'))
              }
              className="w-full h-8 px-3 rounded border border-slate-200 bg-white hover:bg-slate-50 flex items-center gap-2 text-xs text-slate-600 hover:text-slate-900 transition dark:border-slate-700/80 dark:bg-[#0b1424] dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200"
            >
              <Folder size={14} className="text-slate-500 dark:text-slate-400" />
              <span>{t('designer.properties.chooseImage', 'Chọn ảnh nền...')}</span>
            </button>
          </div>

          {/* Fill Mode */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('designer.properties.fillMode', 'Chế độ vừa khung')}
            </label>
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
                <SelectItem value="Fit">{t('designer.properties.fillFit', 'Vừa vặn (Fit)')}</SelectItem>
                <SelectItem value="Cover">{t('designer.properties.fillCover', 'Bao phủ (Cover)')}</SelectItem>
                <SelectItem value="Stretch">{t('designer.properties.fillStretch', 'Kéo giãn (Stretch)')}</SelectItem>
                <SelectItem value="Center">{t('designer.properties.fillCenter', 'Căn giữa (Center)')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* GRID SETTINGS */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 space-y-3">
            <div className="font-bold text-xs text-slate-900 dark:text-white tracking-tight">
              {t('designer.properties.gridSettings', 'Cài đặt lưới')}
            </div>

            {/* Show Grid Switch */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-700 dark:text-slate-300">
                {t('designer.properties.showGrid', 'Hiện lưới')}
              </span>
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
              <span className="text-xs text-slate-700 dark:text-slate-300">
                {t('designer.properties.gridSize', 'Kích thước lưới')}
              </span>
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
              <span className="text-xs text-slate-700 dark:text-slate-300">
                {t('designer.properties.gridColor', 'Màu lưới')}
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={toHexColor(gridColor, '#94a3b8')}
                  onChange={(e) => {
                    handleField('gridColor', e.target.value)
                  }}
                  className="h-7 w-8 cursor-pointer rounded border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-[#0b1424]"
                  aria-label={t('designer.properties.gridColor', 'Màu lưới')}
                />
                <Input
                  value={gridColor}
                  onChange={(e) => {
                    handleField('gridColor', e.target.value)
                  }}
                  className="h-7 w-20 text-xs bg-white border-slate-200 font-mono text-slate-900 px-1.5 dark:bg-[#0b1424] dark:border-slate-700 dark:text-white"
                  aria-label={t('designer.properties.gridColor', 'Màu lưới')}
                />
              </div>
            </div>

            {/* Snap to Grid Switch */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-700 dark:text-slate-300">
                {t('designer.properties.snapToGrid', 'Bám dính lưới')}
              </span>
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

          {/* CANVAS RESOLUTION */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-slate-900 dark:text-white tracking-tight flex items-center gap-1.5">
                <Monitor size={14} className="text-slate-400" />
                <span>{t('designer.properties.resolution', 'Độ phân giải')}</span>
              </span>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {screenWidth} × {screenHeight}
              </span>
            </div>

            {/* Preset Selector */}
            <div className="space-y-1">
              <Select
                value={
                  RESOLUTION_OPTIONS.find((opt) => opt.width === screenWidth && opt.height === screenHeight)?.label ??
                  'custom'
                }
                onValueChange={(val) => {
                  if (val === 'custom') return
                  const matched = RESOLUTION_OPTIONS.find((opt) => opt.label === val)
                  if (matched) {
                    handleField('resolution', matched.label)
                  }
                }}
              >
                <SelectTrigger className="h-8 text-xs bg-white border-slate-200 text-slate-900 dark:bg-[#0b1424] dark:border-slate-700/80 dark:text-white">
                  <SelectValue placeholder={t('designer.properties.customResolution', 'Tùy chỉnh (Custom)')} />
                </SelectTrigger>
                <SelectContent className="text-xs">
                  <SelectGroup>
                    <SelectLabel className="text-[10px] uppercase tracking-wider text-slate-400 font-bold px-2 py-1 flex items-center gap-1.5">
                      <Monitor size={12} /> Desktop / HMI
                    </SelectLabel>
                    {RESOLUTION_OPTIONS.filter((opt) => opt.category === 'desktop').map((opt) => (
                      <SelectItem key={opt.label} value={opt.label}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                  <SelectSeparator className="my-1 bg-slate-100 dark:bg-slate-800" />
                  <SelectGroup>
                    <SelectLabel className="text-[10px] uppercase tracking-wider text-slate-400 font-bold px-2 py-1 flex items-center gap-1.5">
                      <Tablet size={12} /> Tablet
                    </SelectLabel>
                    {RESOLUTION_OPTIONS.filter((opt) => opt.category === 'tablet').map((opt) => (
                      <SelectItem key={opt.label} value={opt.label}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                  <SelectSeparator className="my-1 bg-slate-100 dark:bg-slate-800" />
                  <SelectGroup>
                    <SelectLabel className="text-[10px] uppercase tracking-wider text-slate-400 font-bold px-2 py-1 flex items-center gap-1.5">
                      <Smartphone size={12} /> Mobile
                    </SelectLabel>
                    {RESOLUTION_OPTIONS.filter((opt) => opt.category === 'mobile').map((opt) => (
                      <SelectItem key={opt.label} value={opt.label}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                  <SelectSeparator className="my-1 bg-slate-100 dark:bg-slate-800" />
                  <SelectItem value="custom" disabled>
                    {t('designer.properties.customResolution', 'Tùy chỉnh (Custom)')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Custom Width & Height Inputs */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('designer.properties.width', 'Chiều rộng')} (W)
                </span>
                <NumberInput
                  value={screenWidth}
                  min={320}
                  max={7680}
                  step={10}
                  unit="px"
                  onValueChange={(val) => {
                    handleField('width', val)
                  }}
                  className="h-7 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('designer.properties.height', 'Chiều cao')} (H)
                </span>
                <NumberInput
                  value={screenHeight}
                  min={240}
                  max={4320}
                  step={10}
                  unit="px"
                  onValueChange={(val) => {
                    handleField('height', val)
                  }}
                  className="h-7 text-xs font-mono"
                />
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === 'binding' ? (
        /* Binding Tab */
        <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-8 sm:pb-10 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))] text-xs text-slate-600 dark:text-slate-400 space-y-3">
          <div className="font-bold text-sm text-slate-900 dark:text-white">
            {t('designer.properties.bindingTitle', 'Liên kết biến dữ liệu')}
          </div>
          <p className="text-[11px]">
            {t(
              'designer.properties.bindingDesc',
              'Liên kết các thuộc tính màn hình và biến trạng thái toàn cục với PLC/OPC Tags.',
            )}
          </p>
          <div className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-1 dark:bg-[#0b1424] dark:border-slate-800">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {t('designer.properties.globalTags', 'Biến toàn cục')}
            </span>
            <p className="text-[11px] text-slate-500">
              {t('designer.properties.noTagsBound', 'Chưa có liên kết biến nào cho màn hình này.')}
            </p>
          </div>
        </div>
      ) : activeTab === 'actions' ? (
        /* Actions Tab */
        <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-8 sm:pb-10 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))] text-xs text-slate-600 dark:text-slate-400 space-y-3">
          <div className="font-bold text-sm text-slate-900 dark:text-white">
            {t('designer.properties.actionsTitle', 'Sự kiện & Hành động màn hình')}
          </div>
          <p>
            {t(
              'designer.properties.actionsDesc',
              'Cấu hình kịch bản khi mở màn hình (onLoad), thoát (onUnload), hoặc bấm phím tắt.',
            )}
          </p>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1 dark:bg-[#0b1424] dark:border-slate-800">
            <span className="font-semibold text-slate-800 dark:text-slate-200">onScreenLoad</span>
            <p className="text-[11px] text-slate-500">
              {t('designer.properties.onScreenLoadHint', 'Kích hoạt làm mới dữ liệu chu kỳ 500ms.')}
            </p>
          </div>
        </div>
      ) : (
        /* States Tab */
        <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-8 sm:pb-10 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))] text-xs text-slate-600 dark:text-slate-400 space-y-3">
          <div className="font-bold text-sm text-slate-900 dark:text-white">
            {t('designer.properties.statesTitle', 'Trạng thái hiển thị màn hình')}
          </div>
          <p>
            {t(
              'designer.properties.statesDesc',
              'Quản lý các trạng thái hiển thị (Mặc định, Chế độ cảnh báo, Giao diện tối).',
            )}
          </p>
          <div className="p-2.5 rounded bg-blue-50/70 border border-blue-200 flex items-center justify-between text-slate-900 font-medium dark:bg-[#0b1424] dark:border-blue-500/50 dark:text-white">
            <span>{t('designer.properties.normalOperation', 'Hoạt động bình thường')}</span>
            <Check size={14} className="text-blue-600 dark:text-blue-400" />
          </div>
        </div>
      )}
    </aside>
  )
}
