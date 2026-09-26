import WidgetCodePanel from '@/features/project-code/WidgetCodePanel'
import { AlignCenter, AlignLeft, AlignRight, ImagePlus, Loader2, PanelRightClose, Trash2 } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { DynamicIcon, iconNames, type IconName } from 'lucide-react/dynamic'
import { resolveApiAssetUrl } from '@/api/http-client'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { NumberInput } from '@/components/ui/number-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useProjectTranslations } from '@/features/projects/use-project-localization'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '../designer.types'
import DataBindingPanel from './DataBindingPanel'
import WidgetActionsPanel from './WidgetActionsPanel'

interface WidgetPropertyPanelProps {
  widget: DesignerWidget
  widgets: DesignerWidget[]
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
  onDelete: () => void
  onImageUpload?: (file: File) => Promise<string>
  projectId?: string
  onOpenCode?: (id?: string) => void
  onClose?: () => void
}

export default function WidgetPropertyPanel({
  widget,
  widgets,
  onChange,
  onConfigChange,
  onDelete,
  onImageUpload,
  projectId,
  onClose,
  onOpenCode,
}: WidgetPropertyPanelProps) {
  const { t } = useTranslation()
  const type = widget.type.toUpperCase()
  const textTypes = ['TEXT', 'BUTTON', 'PUSH_BUTTON', 'NAVIGATION_BUTTON', 'POPUP_BUTTON']
  const imageInputRef = useRef<HTMLInputElement>(null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const translationsQuery = useProjectTranslations(projectId)
  const widgetTranslations = useMemo(
    () =>
      (translationsQuery.data ?? [])
        .filter((translation) => translation.widgetId === widget.id)
        .sort(
          (left, right) =>
            Number(right.language.isDefault) - Number(left.language.isDefault) ||
            left.language.displayName.localeCompare(right.language.displayName) ||
            left.property.localeCompare(right.property),
        ),
    [translationsQuery.data, widget.id],
  )
  const [iconSearch, setIconSearch] = useState('')
  const filteredIconNames = useMemo(() => {
    const query = iconSearch.trim().toLowerCase()
    return iconNames.filter((name) => !query || name.includes(query)).slice(0, 72)
  }, [iconSearch])

  async function uploadImage(file?: File) {
    if (!file || !onImageUpload) return
    setUploadingImage(true)
    setUploadError('')
    try {
      await onImageUpload(file)
    } catch (error) {
      setUploadError(
        error instanceof Error ? error.message : t('designer.properties.uploadImageFailed', 'Không thể tải ảnh lên.'),
      )
    } finally {
      setUploadingImage(false)
      if (imageInputRef.current) imageInputRef.current.value = ''
    }
  }

  return (
    <aside className="z-20 flex h-full w-full shrink-0 select-none flex-col border-slate-200 bg-white text-xs text-slate-800 shadow-xs dark:border-slate-800/80 dark:bg-[#080e1a] dark:text-slate-200">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800/80 dark:bg-[#09101d]">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
            {widget.name || t(`designer.palette.items.${type}`, type)}
          </p>
          <p className="font-mono text-[10px] text-blue-600 dark:text-blue-400">{type}</p>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
            onClick={onDelete}
            aria-label={t('designer.properties.deleteWidget', 'Xóa widget')}
            title={t('designer.properties.deleteWidget', 'Xóa widget')}
          >
            <Trash2 size={14} className="text-rose-600 dark:text-rose-400" />
          </Button>
          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              onClick={onClose}
              aria-label={t('designer.properties.close', 'Đóng thanh thuộc tính')}
              title={t('designer.properties.close', 'Đóng thanh thuộc tính')}
            >
              <PanelRightClose size={15} />
            </Button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 pb-8 sm:pb-10 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))]">
        <Section title={t('designer.properties.component', 'Thành phần')}>
          <Field label={t('designer.properties.name', 'Tên')}>
            <Input
              value={widget.name ?? ''}
              disabled
              title={t('designer.properties.nameDisabledTooltip', 'Tên component không thể thay đổi')}
              className="h-9 cursor-not-allowed rounded-md border-slate-200 bg-slate-100 text-xs text-slate-500 opacity-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label={t('designer.properties.positionX', 'X')}
              value={widget.x}
              unit="px"
              onChange={(x) => onChange({ x })}
            />
            <NumberField
              label={t('designer.properties.positionY', 'Y')}
              value={widget.y}
              unit="px"
              onChange={(y) => onChange({ y })}
            />
            <NumberField
              label={t('designer.properties.width', 'Chiều rộng')}
              value={widget.width}
              min={1}
              unit="px"
              onChange={(width) => onChange({ width })}
            />
            <NumberField
              label={t('designer.properties.height', 'Chiều cao')}
              value={widget.height}
              min={1}
              unit="px"
              onChange={(height) => onChange({ height })}
            />
            <NumberField
              label={t('designer.properties.rotation', 'Góc xoay')}
              value={widget.rotation}
              unit="°"
              onChange={(rotation) => onChange({ rotation })}
            />
            <NumberField
              label={t('designer.properties.layer', 'Lớp (Layer)')}
              value={widget.zIndex}
              onChange={(zIndex) => onChange({ zIndex })}
            />
          </div>
          <Toggle
            label={t('designer.properties.visible', 'Hiển thị')}
            value={widget.visible !== false}
            onChange={(visible) => onChange({ visible })}
          />
          <Toggle
            label={t('designer.properties.locked', 'Khóa')}
            value={widget.locked === true}
            onChange={(locked) => onChange({ locked })}
          />
        </Section>

        <Section title={t('designer.properties.appearance', 'Giao diện')}>
          <ColorField
            label={t('designer.properties.background', 'Màu nền')}
            value={stringValue(widget.config.background, '#ffffff')}
            onChange={(background) => onConfigChange({ background })}
          />
          <div className="grid grid-cols-2 gap-2">
            <ColorField
              label={t('designer.properties.border', 'Màu viền')}
              value={stringValue(widget.config.borderColor, '#dbe3ef')}
              onChange={(borderColor) => onConfigChange({ borderColor })}
            />
            <NumberField
              label={t('designer.properties.borderWidth', 'Độ dày viền')}
              value={numberValue(widget.config.borderWidth, 0)}
              min={0}
              onChange={(borderWidth) => onConfigChange({ borderWidth })}
            />
            <NumberField
              label={t('designer.properties.cornerRadius', 'Bo góc')}
              value={numberValue(widget.config.radius, 0)}
              min={0}
              onChange={(radius) => onConfigChange({ radius })}
            />
            <NumberField
              label={t('designer.properties.opacity', 'Độ mờ đục')}
              value={numberValue(widget.config.opacity, 1)}
              min={0}
              max={1}
              step={0.05}
              onChange={(opacity) => onConfigChange({ opacity: Math.max(0, Math.min(1, opacity)) })}
            />
          </div>
          {type === 'POPUP' && (
            <>
              <Field label="Tiêu đề popup">
                <Input
                  value={stringValue(widget.config.title, 'Popup')}
                  onChange={(event) => onConfigChange({ title: event.target.value })}
                />
              </Field>
              <Field label="Màu lớp nền tối">
                <Input
                  value={stringValue(widget.config.backdropColor, 'rgba(15, 23, 42, 0.55)')}
                  onChange={(event) => onConfigChange({ backdropColor: event.target.value })}
                  className="font-mono text-xs"
                />
              </Field>
              <Toggle
                label="Nhấp nền tối để đóng"
                value={widget.config.closeOnBackdrop !== false}
                onChange={(closeOnBackdrop) => onConfigChange({ closeOnBackdrop })}
              />
            </>
          )}
        </Section>

        <Section title={t('designer.properties.contentAndStyle', 'Nội dung & Kiểu dáng')}>
          {textTypes.includes(type) && (
            <Field
              label={
                type === 'TEXT'
                  ? t('designer.properties.text', 'Văn bản')
                  : t('designer.properties.buttonText', 'Chữ nút bấm')
              }
            >
              <Input
                value={stringValue(widget.config.text)}
                onChange={(event) => onConfigChange({ text: event.target.value })}
                className="h-8 border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white"
              />
            </Field>
          )}

          {type === 'TEXT' && (
            <>
              <NumberField
                label={t('designer.properties.fontSize', 'Cỡ chữ')}
                value={numberValue(widget.config.fontSize, 16)}
                min={1}
                onChange={(fontSize) => onConfigChange({ fontSize })}
              />
              <ColorField
                label={t('designer.properties.textColor', 'Màu chữ')}
                value={stringValue(widget.config.color, '#f8fafc')}
                onChange={(color) => onConfigChange({ color })}
              />
              <Field label={t('designer.properties.textAlign', 'Căn lề chữ')}>
                <div className="grid grid-cols-3 overflow-hidden rounded-md border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-[#0b1424]">
                  {[
                    { value: 'left', label: t('designer.properties.alignLeft', 'Căn trái'), icon: AlignLeft },
                    { value: 'center', label: t('designer.properties.alignCenter', 'Căn giữa'), icon: AlignCenter },
                    { value: 'right', label: t('designer.properties.alignRight', 'Căn phải'), icon: AlignRight },
                  ].map(({ value, label, icon: Icon }) => {
                    const active = stringValue(widget.config.align, 'center') === value
                    return (
                      <button
                        key={value}
                        type="button"
                        title={label}
                        aria-label={label}
                        aria-pressed={active}
                        onClick={() => onConfigChange({ align: value })}
                        className={`grid h-8 place-items-center border-r border-slate-200 last:border-r-0 dark:border-slate-700 ${active ? 'bg-blue-600 !text-white' : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'}`}
                      >
                        <Icon size={15} />
                      </button>
                    )
                  })}
                </div>
              </Field>
            </>
          )}

          {(type === 'BUTTON' || type === 'PUSH_BUTTON') && (
            <>
              <Field label={t('designer.properties.variant', 'Biến thể')}>
                <Select
                  value={stringValue(widget.config.variant, 'primary')}
                  onValueChange={(variant) => onConfigChange({ variant })}
                >
                  <SelectTrigger className="h-8 border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="primary">
                      {t('designer.properties.variantPrimary', 'Chính (Primary)')}
                    </SelectItem>
                    <SelectItem value="secondary">
                      {t('designer.properties.variantSecondary', 'Phụ (Secondary)')}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Toggle
                label={t('designer.properties.disabled', 'Vô hiệu hóa')}
                value={widget.config.disabled === true}
                onChange={(disabled) => onConfigChange({ disabled })}
              />
              <ColorField
                label={t('designer.properties.textColor', 'Màu chữ')}
                value={stringValue(widget.config.textColor, '#ffffff')}
                onChange={(textColor) => onConfigChange({ textColor })}
              />
            </>
          )}

          {type === 'IMAGE' && (
            <>
              {typeof widget.config.src === 'string' && widget.config.src && (
                <img
                  src={resolveApiAssetUrl(widget.config.src)}
                  alt={t('designer.properties.imagePreviewAlt', 'Xem trước hình ảnh')}
                  className="h-28 w-full rounded border border-slate-700 bg-slate-950 object-contain"
                />
              )}
              <input
                ref={imageInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(event) => void uploadImage(event.target.files?.[0])}
              />
              <Button
                type="button"
                variant="outline"
                className="h-8 w-full gap-2 border-slate-200 bg-white text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0b1424] dark:text-slate-200 dark:hover:bg-slate-800"
                disabled={uploadingImage || !onImageUpload}
                onClick={() => imageInputRef.current?.click()}
              >
                {uploadingImage ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}
                {uploadingImage
                  ? t('designer.properties.uploadingImage', 'Đang tải ảnh…')
                  : t('designer.properties.uploadImageFromDevice', 'Tải ảnh từ máy')}
              </Button>
              {uploadError && (
                <p role="alert" className="text-[11px] text-rose-600 dark:text-rose-400">
                  {uploadError}
                </p>
              )}
              <Field label={t('designer.properties.imageUrl', 'Đường dẫn ảnh')}>
                <Input
                  value={stringValue(widget.config.src)}
                  onChange={(event) => onConfigChange({ src: event.target.value })}
                  className="h-8 border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white"
                />
              </Field>
              <Field label={t('designer.properties.objectFit', 'Kiểu hiển thị ảnh')}>
                <Select
                  value={stringValue(widget.config.objectFit, 'contain')}
                  onValueChange={(objectFit) => onConfigChange({ objectFit })}
                >
                  <SelectTrigger className="h-8 border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="contain">
                      {t('designer.properties.fitContain', 'Vừa khung (Contain)')}
                    </SelectItem>
                    <SelectItem value="cover">{t('designer.properties.fitCover', 'Bao phủ (Cover)')}</SelectItem>
                    <SelectItem value="fill">{t('designer.properties.fitFill', 'Kéo dãn (Fill)')}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </>
          )}

          {type === 'ICON' && (
            <>
              <Field label={t('designer.properties.lucideIcon', 'Biểu tượng Lucide')}>
                <Input
                  value={iconSearch}
                  onChange={(event) => setIconSearch(event.target.value)}
                  placeholder={t('designer.properties.searchIconsPlaceholder', 'Tìm icon, ví dụ: alarm, motor…')}
                  className="h-8 border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white"
                />
              </Field>
              <div className="grid max-h-48 grid-cols-6 gap-1 overflow-y-auto rounded-md border border-slate-200 bg-slate-50 p-1.5 dark:border-slate-800 dark:bg-[#0b1424]">
                {filteredIconNames.map((name) => {
                  const active = stringValue(widget.config.icon, 'activity') === name
                  return (
                    <button
                      key={name}
                      type="button"
                      title={name}
                      aria-label={t('designer.properties.selectIcon', 'Chọn biểu tượng {{name}}', { name })}
                      aria-pressed={active}
                      onClick={() => onConfigChange({ icon: name })}
                      className={`grid aspect-square place-items-center rounded border transition ${
                        active
                          ? 'border-blue-500 bg-blue-50 text-blue-600 dark:border-blue-500 dark:bg-blue-500/20 dark:text-blue-300'
                          : 'border-transparent text-slate-500 hover:border-slate-300 hover:bg-slate-200/50 hover:text-slate-900 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white'
                      }`}
                    >
                      <DynamicIcon name={name as IconName} size={16} />
                    </button>
                  )
                })}
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                {t('designer.properties.currentlySelected', 'Đang chọn:')}{' '}
                <span className="font-mono text-blue-600 dark:text-blue-300">
                  {stringValue(widget.config.icon, 'activity')}
                </span>
                {iconSearch &&
                  ` · ${t('designer.properties.firstResults', '{{count}} kết quả đầu tiên', { count: filteredIconNames.length })}`}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <ColorField
                  label={t('designer.properties.color', 'Màu sắc')}
                  value={stringValue(widget.config.color, '#2563eb')}
                  onChange={(color) => onConfigChange({ color })}
                />
                <NumberField
                  label={t('designer.properties.size', 'Kích cỡ')}
                  value={numberValue(widget.config.size, Math.min(widget.width, widget.height) * 0.55)}
                  min={12}
                  onChange={(size) => onConfigChange({ size })}
                />
                <NumberField
                  label={t('designer.properties.strokeWidth', 'Độ dày nét')}
                  value={numberValue(widget.config.strokeWidth, 2)}
                  min={0.5}
                  max={4}
                  step={0.25}
                  onChange={(strokeWidth) => onConfigChange({ strokeWidth })}
                />
                <NumberField
                  label={t('designer.properties.cornerRadius', 'Bo góc')}
                  value={numberValue(widget.config.radius, 10)}
                  min={0}
                  onChange={(radius) => onConfigChange({ radius })}
                />
              </div>
            </>
          )}

          {(type === 'RECTANGLE' || type === 'ELLIPSE' || type === 'LINE') && (
            <>
              {type !== 'LINE' && (
                <ColorField
                  label={t('designer.properties.fill', 'Màu tô (Fill)')}
                  value={stringValue(widget.config.fill, '#1e293b')}
                  onChange={(fill) => onConfigChange({ fill })}
                />
              )}
              <ColorField
                label={t('designer.properties.strokeColor', 'Màu viền (Stroke)')}
                value={stringValue(widget.config.stroke, '#64748b')}
                onChange={(stroke) => onConfigChange({ stroke })}
              />
              <NumberField
                label={t('designer.properties.strokeWidth', 'Độ dày viền')}
                value={numberValue(widget.config.strokeWidth, 1)}
                min={1}
                onChange={(strokeWidth) => onConfigChange({ strokeWidth })}
              />
            </>
          )}

          {(type === 'INDICATOR' || type === 'LED') && (
            <>
              <Field label={t('designer.properties.label', 'Nhãn')}>
                <Input
                  value={stringValue(widget.config.label)}
                  onChange={(event) => onConfigChange({ label: event.target.value })}
                  className="h-8 border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white"
                />
              </Field>
              <Toggle
                label={t('designer.properties.active', 'Kích hoạt')}
                value={widget.config.state === 'on'}
                onChange={(active) => onConfigChange({ state: active ? 'on' : 'off' })}
              />
              <ColorField
                label={t('designer.properties.onColor', 'Màu bật (On)')}
                value={stringValue(widget.config.colorOn, '#22c55e')}
                onChange={(colorOn) => onConfigChange({ colorOn })}
              />
              <ColorField
                label={t('designer.properties.offColor', 'Màu tắt (Off)')}
                value={stringValue(widget.config.colorOff, '#475569')}
                onChange={(colorOff) => onConfigChange({ colorOff })}
              />
            </>
          )}

          {type === 'GAUGE' && (
            <>
              <NumberField
                label={t('designer.properties.value', 'Giá trị')}
                value={numberValue(widget.config.value, 0)}
                onChange={(value) => onConfigChange({ value })}
              />
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label={t('designer.properties.min', 'Tối thiểu (Min)')}
                  value={numberValue(widget.config.min, 0)}
                  onChange={(min) => onConfigChange({ min })}
                />
                <NumberField
                  label={t('designer.properties.max', 'Tối đa (Max)')}
                  value={numberValue(widget.config.max, 100)}
                  onChange={(max) => onConfigChange({ max })}
                />
              </div>
              <Field label={t('designer.properties.unit', 'Đơn vị')}>
                <Input
                  value={stringValue(widget.config.unit)}
                  onChange={(event) => onConfigChange({ unit: event.target.value })}
                  className="h-8 border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white"
                />
              </Field>
              <ColorField
                label={t('designer.properties.valueBar', 'Thanh giá trị')}
                value={stringValue(widget.config.color, '#60a5fa')}
                onChange={(color) => onConfigChange({ color })}
              />
              <ColorField
                label={t('designer.properties.trackColor', 'Màu rãnh')}
                value={stringValue(widget.config.trackColor, '#334155')}
                onChange={(trackColor) => onConfigChange({ trackColor })}
              />
              <ColorField
                label={t('designer.properties.textColor', 'Màu chữ')}
                value={stringValue(widget.config.textColor, '#e2e8f0')}
                onChange={(textColor) => onConfigChange({ textColor })}
              />
            </>
          )}

          {type === 'CHART' && (
            <>
              <ColorField
                label={t('designer.properties.lineColor', 'Màu đường vẽ')}
                value={stringValue(widget.config.color, '#38bdf8')}
                onChange={(color) => onConfigChange({ color })}
              />
              <ColorField
                label={t('designer.properties.gridColor', 'Màu lưới')}
                value={stringValue(widget.config.gridColor, '#334155')}
                onChange={(gridColor) => onConfigChange({ gridColor })}
              />
            </>
          )}

          {type === 'NUMERIC_VALUE' && (
            <>
              <Field label={t('designer.properties.label', 'Nhãn')}>
                <Input
                  value={stringValue(widget.config.label)}
                  onChange={(event) => onConfigChange({ label: event.target.value })}
                  className="h-8 border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white"
                />
              </Field>
              <NumberField
                label={t('designer.properties.value', 'Giá trị')}
                value={numberValue(widget.config.value, 0)}
                onChange={(value) => onConfigChange({ value })}
              />
              <Field label={t('designer.properties.unit', 'Đơn vị')}>
                <Input
                  value={stringValue(widget.config.unit)}
                  onChange={(event) => onConfigChange({ unit: event.target.value })}
                  className="h-8 border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white"
                />
              </Field>
              <Field label={t('designer.properties.trend', 'Xu hướng')}>
                <Input
                  value={stringValue(widget.config.trend)}
                  onChange={(event) => onConfigChange({ trend: event.target.value })}
                  placeholder="+12%"
                  className="h-8 border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white"
                />
              </Field>
              <ColorField
                label={t('designer.properties.iconColor', 'Màu biểu tượng')}
                value={stringValue(widget.config.iconColor, '#2563eb')}
                onChange={(iconColor) => onConfigChange({ iconColor })}
              />
              <ColorField
                label={t('designer.properties.iconBackground', 'Nền biểu tượng')}
                value={stringValue(widget.config.iconBackground, '#eff6ff')}
                onChange={(iconBackground) => onConfigChange({ iconBackground })}
              />
              <ColorField
                label={t('designer.properties.valueColor', 'Màu giá trị')}
                value={stringValue(widget.config.textColor, '#0f172a')}
                onChange={(textColor) => onConfigChange({ textColor })}
              />
              <ColorField
                label={t('designer.properties.labelColor', 'Màu nhãn')}
                value={stringValue(widget.config.labelColor, '#64748b')}
                onChange={(labelColor) => onConfigChange({ labelColor })}
              />
              <ColorField
                label={t('designer.properties.trendColor', 'Màu xu hướng')}
                value={stringValue(widget.config.trendColor, '#059669')}
                onChange={(trendColor) => onConfigChange({ trendColor })}
              />
            </>
          )}

          {(type === 'PANEL' || type === 'GROUP') && (
            <>
              <Field label={t('designer.properties.title', 'Tiêu đề')}>
                <Input
                  value={stringValue(widget.config.title)}
                  onChange={(event) => onConfigChange({ title: event.target.value })}
                  className="h-8 border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white"
                />
              </Field>
              <ColorField
                label={t('designer.properties.background', 'Màu nền')}
                value={stringValue(widget.config.background, '#ffffff')}
                onChange={(background) => onConfigChange({ background })}
              />
              <ColorField
                label={t('designer.properties.border', 'Màu viền')}
                value={stringValue(widget.config.borderColor, '#dbe3ef')}
                onChange={(borderColor) => onConfigChange({ borderColor })}
              />
              <NumberField
                label={t('designer.properties.cornerRadius', 'Bo góc')}
                value={numberValue(widget.config.radius, 12)}
                min={0}
                onChange={(radius) => onConfigChange({ radius })}
              />
              <Toggle
                label={t('designer.properties.shadow', 'Đổ bóng')}
                value={widget.config.shadow !== false}
                onChange={(shadow) => onConfigChange({ shadow })}
              />
            </>
          )}

          {['PROGRESS_BAR', 'TANK', 'SLIDER', 'NUMERIC_INPUT'].includes(type) && (
            <>
              <Field label={t('designer.properties.label', 'Nhãn')}>
                <Input
                  value={stringValue(widget.config.label)}
                  onChange={(event) => onConfigChange({ label: event.target.value })}
                  className="h-8 border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white"
                />
              </Field>
              <NumberField
                label={t('designer.properties.value', 'Giá trị')}
                value={numberValue(widget.config.value, 0)}
                onChange={(value) => onConfigChange({ value })}
              />
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label={t('designer.properties.min', 'Tối thiểu (Min)')}
                  value={numberValue(widget.config.min, 0)}
                  onChange={(min) => onConfigChange({ min })}
                />
                <NumberField
                  label={t('designer.properties.max', 'Tối đa (Max)')}
                  value={numberValue(widget.config.max, 100)}
                  onChange={(max) => onConfigChange({ max })}
                />
              </div>
              <Field label={t('designer.properties.unit', 'Đơn vị')}>
                <Input
                  value={stringValue(widget.config.unit)}
                  onChange={(event) => onConfigChange({ unit: event.target.value })}
                  className="h-8 border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white"
                />
              </Field>
              {type === 'PROGRESS_BAR' && (
                <>
                  <ColorField
                    label={t('designer.properties.barColor', 'Màu thanh tiến trình')}
                    value={stringValue(widget.config.color, '#2563eb')}
                    onChange={(color) => onConfigChange({ color })}
                  />
                  <ColorField
                    label={t('designer.properties.trackColor', 'Màu rãnh')}
                    value={stringValue(widget.config.trackColor, '#e2e8f0')}
                    onChange={(trackColor) => onConfigChange({ trackColor })}
                  />
                </>
              )}
            </>
          )}

          {['ALARM_LIST', 'TAG_TABLE', 'REALTIME_TREND'].includes(type) && (
            <>
              <Field label={t('designer.properties.title', 'Tiêu đề')}>
                <Input
                  value={stringValue(widget.config.title)}
                  onChange={(event) => onConfigChange({ title: event.target.value })}
                  className="h-8 border-slate-200 bg-white text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white"
                />
              </Field>
              <ColorField
                label={t('designer.properties.titleColor', 'Màu tiêu đề')}
                value={stringValue(widget.config.titleColor, '#0f172a')}
                onChange={(titleColor) => onConfigChange({ titleColor })}
              />
              <ColorField
                label={t('designer.properties.headerOrGrid', 'Tiêu đề / Lưới')}
                value={stringValue(
                  type === 'REALTIME_TREND' ? widget.config.gridColor : widget.config.headerBackground,
                  '#e2e8f0',
                )}
                onChange={(color) =>
                  onConfigChange(type === 'REALTIME_TREND' ? { gridColor: color } : { headerBackground: color })
                }
              />
              <ColorField
                label={t('designer.properties.contentColor', 'Màu nội dung')}
                value={stringValue(widget.config.textColor, '#334155')}
                onChange={(textColor) => onConfigChange({ textColor })}
              />
              {type === 'ALARM_LIST' && (
                <ColorField
                  label={t('designer.properties.alarmIcon', 'Biểu tượng cảnh báo')}
                  value={stringValue(widget.config.iconColor, '#f59e0b')}
                  onChange={(iconColor) => onConfigChange({ iconColor })}
                />
              )}
            </>
          )}

          {['MOTOR', 'PUMP', 'VALVE', 'CONVEYOR', 'FAN', 'SENSOR', 'HEATER', 'CIRCUIT_BREAKER'].includes(type) && (
            <>
              <ColorField
                label={t('designer.properties.runningColor', 'Màu đang chạy')}
                value={stringValue(widget.config.runningColor, '#10b981')}
                onChange={(runningColor) => onConfigChange({ runningColor })}
              />
              <ColorField
                label={t('designer.properties.stoppedColor', 'Màu dừng')}
                value={stringValue(widget.config.stoppedColor, '#64748b')}
                onChange={(stoppedColor) => onConfigChange({ stoppedColor })}
              />
              <ColorField
                label={t('designer.properties.alarmColor', 'Màu cảnh báo')}
                value={stringValue(widget.config.alarmColor, '#ef4444')}
                onChange={(alarmColor) => onConfigChange({ alarmColor })}
              />
              <ColorField
                label={t('designer.properties.badgeBackground', 'Nền huy hiệu')}
                value={stringValue(widget.config.badgeBackground, '#f1f5f9')}
                onChange={(badgeBackground) => onConfigChange({ badgeBackground })}
              />
            </>
          )}

          {type === 'TANK' && (
            <>
              <ColorField
                label={t('designer.properties.liquidColor', 'Màu chất lỏng')}
                value={stringValue(widget.config.fillColor, '#38bdf8')}
                onChange={(fillColor) => onConfigChange({ fillColor })}
              />
              <ColorField
                label={t('designer.properties.emptyColor', 'Màu khoảng trống')}
                value={stringValue(widget.config.emptyColor, '#f1f5f9')}
                onChange={(emptyColor) => onConfigChange({ emptyColor })}
              />
              <ColorField
                label={t('designer.properties.tankBorder', 'Viền bồn chứa')}
                value={stringValue(widget.config.tankBorderColor, '#94a3b8')}
                onChange={(tankBorderColor) => onConfigChange({ tankBorderColor })}
              />
            </>
          )}

          {type === 'PIPE' && (
            <>
              <ColorField
                label={t('designer.properties.pipeColor', 'Màu ống')}
                value={stringValue(widget.config.color, '#94a3b8')}
                onChange={(color) => onConfigChange({ color })}
              />
              <ColorField
                label={t('designer.properties.flowColor', 'Màu dòng chảy')}
                value={stringValue(widget.config.flowColor, '#38bdf8')}
                onChange={(flowColor) => onConfigChange({ flowColor })}
              />
              <ColorField
                label={t('designer.properties.flowHighlight', 'Điểm sáng dòng chảy')}
                value={stringValue(widget.config.flowHighlightColor, '#bae6fd')}
                onChange={(flowHighlightColor) => onConfigChange({ flowHighlightColor })}
              />
            </>
          )}

          {![
            'TEXT',
            'BUTTON',
            'PUSH_BUTTON',
            'NAVIGATION_BUTTON',
            'POPUP_BUTTON',
            'IMAGE',
            'RECTANGLE',
            'ELLIPSE',
            'LINE',
            'INDICATOR',
            'LED',
            'GAUGE',
            'CHART',
            'NUMERIC_VALUE',
            'PANEL',
            'GROUP',
            'PROGRESS_BAR',
            'TANK',
            'SLIDER',
            'NUMERIC_INPUT',
            'ALARM_LIST',
            'TAG_TABLE',
            'REALTIME_TREND',
          ].includes(type) && (
            <p className="rounded border border-dashed border-slate-700 p-3 text-[11px] text-slate-500">
              {t('designer.properties.customJsonHint', 'Thuộc tính riêng của widget này có thể chỉnh trong JSON.')}
            </p>
          )}
        </Section>

        <WidgetActionsPanel
          projectId={projectId}
          widget={widget}
          widgets={widgets}
          onChange={(actions) => onChange({ actions })}
        />

        <DataBindingPanel projectId={projectId} widget={widget} onChange={(bindings) => onChange({ bindings })} />

        <WidgetCodePanel projectId={projectId} widget={widget} onChange={onConfigChange} onOpenCode={onOpenCode} />

        <Section title={t('designer.properties.translations', 'Bản dịch')}>
          {translationsQuery.isLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 size={13} className="animate-spin" />
              <span>{t('common.loading', 'Đang tải…')}</span>
            </div>
          ) : translationsQuery.error ? (
            <p className="text-xs text-destructive">
              {t('designer.properties.loadTranslationsError', 'Không thể tải bản dịch.')}
            </p>
          ) : widgetTranslations.length ? (
            <div className="divide-y divide-slate-200 overflow-hidden rounded-md border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {widgetTranslations.map((translation) => (
                <div key={translation.id} className="flex items-start gap-3 px-2.5 py-2">
                  <div className="w-24 min-w-0 shrink-0">
                    <div className="flex items-center gap-1">
                      <span className="truncate font-medium" title={translation.language.displayName}>
                        {translation.language.displayName}
                      </span>
                      {translation.language.isDefault && (
                        <Badge variant="outline" size="sm" className="h-4 px-1 text-[8px] text-primary">
                          {t('designer.properties.defaultLanguage', 'Gốc')}
                        </Badge>
                      )}
                    </div>
                    <p className="truncate text-[9px] text-muted-foreground" title={translation.property}>
                      {translationPropertyLabel(translation.property, t)}
                    </p>
                  </div>
                  <p
                    className="min-w-0 flex-1 break-words text-right text-xs text-foreground"
                    title={translation.value}
                  >
                    {translation.value}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t('designer.properties.noTranslationsForWidget', 'Chưa có bản dịch cho tiện ích này.')}
            </p>
          )}
        </Section>
      </div>
    </aside>
  )
}

function translationPropertyLabel(property: string, t: (key: string, fallback: string) => string) {
  const prop = property.split('.').at(-1) ?? ''
  const keyMap: Record<string, [string, string]> = {
    text: ['designer.properties.transPropText', 'Nội dung'],
    label: ['designer.properties.transPropLabel', 'Nhãn'],
    title: ['designer.properties.transPropTitle', 'Tiêu đề'],
    placeholder: ['designer.properties.transPropPlaceholder', 'Gợi ý'],
    description: ['designer.properties.transPropDescription', 'Mô tả'],
    tooltip: ['designer.properties.transPropTooltip', 'Chú thích'],
    unit: ['designer.properties.transPropUnit', 'Đơn vị'],
  }
  const entry = keyMap[prop]
  return entry ? t(entry[0], entry[1]) : property
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="border-b border-slate-200 pb-2 font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-200">
        {title}
      </h3>
      {children}
    </section>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="font-medium text-slate-600 dark:text-slate-400">{label}</span>
      {children}
    </label>
  )
}

function NumberField({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string
  value: number
  min?: number
  max?: number
  step?: number
  unit?: string
  onChange: (value: number) => void
}) {
  return (
    <Field label={label}>
      <NumberInput min={min} max={max} step={step} unit={unit} value={value} onValueChange={onChange} />
    </Field>
  )
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const pickerValue = /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'
  return (
    <Field label={label}>
      <div className="flex gap-2">
        <input
          type="color"
          value={pickerValue}
          onChange={(event) => onChange(event.target.value)}
          className="h-8 w-9 rounded border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-[#0b1424]"
        />
        <Input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-8 border-slate-200 bg-white font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0b1424] dark:text-white"
        />
      </div>
    </Field>
  )
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex items-center justify-between text-slate-700 dark:text-slate-300">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        onClick={() => onChange(!value)}
        className={`relative h-5 w-9 rounded-full ${value ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'}`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${value ? 'left-[18px]' : 'left-0.5'}`}
        />
      </button>
    </label>
  )
}

function stringValue(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback
}
function numberValue(value: unknown, fallback: number) {
  return typeof value === 'number' ? value : fallback
}
