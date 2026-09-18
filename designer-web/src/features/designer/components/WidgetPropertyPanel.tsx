import { AlignCenter, AlignLeft, AlignRight, ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { resolveApiAssetUrl } from '@/api/http-client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '../designer.types'

interface WidgetPropertyPanelProps {
  widget: DesignerWidget
  onChange: (patch: WidgetPatch) => void
  onConfigChange: (patch: WidgetConfig) => void
  onDelete: () => void
  onImageUpload?: (file: File) => Promise<string>
}

export default function WidgetPropertyPanel({
  widget,
  onChange,
  onConfigChange,
  onDelete,
  onImageUpload,
}: WidgetPropertyPanelProps) {
  const type = widget.type.toUpperCase()
  const textTypes = ['TEXT', 'BUTTON', 'PUSH_BUTTON', 'NAVIGATION_BUTTON', 'POPUP_BUTTON']
  const imageInputRef = useRef<HTMLInputElement>(null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [uploadError, setUploadError] = useState('')

  async function uploadImage(file?: File) {
    if (!file || !onImageUpload) return
    setUploadingImage(true)
    setUploadError('')
    try {
      await onImageUpload(file)
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Không thể tải ảnh lên.')
    } finally {
      setUploadingImage(false)
      if (imageInputRef.current) imageInputRef.current.value = ''
    }
  }

  return (
    <aside className="z-20 flex h-full w-72 shrink-0 select-none flex-col border-l border-slate-800/80 bg-[#080e1a] text-xs">
      <div className="flex items-center justify-between border-b border-slate-800/80 bg-[#09101d] px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">{widget.name || type}</p>
          <p className="font-mono text-[10px] text-blue-400">{type}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-slate-500 hover:text-rose-400"
          onClick={onDelete}
          aria-label="Xóa widget"
        >
          <Trash2 size={14} />
        </Button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        <Section title="Component">
          <Field label="Name">
            <Input
              value={widget.name ?? ''}
              onChange={(event) => onChange({ name: event.target.value })}
              className="h-8 border-slate-700 bg-[#0b1424] text-xs text-white"
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="X" value={widget.x} onChange={(x) => onChange({ x })} />
            <NumberField label="Y" value={widget.y} onChange={(y) => onChange({ y })} />
            <NumberField label="Width" value={widget.width} min={1} onChange={(width) => onChange({ width })} />
            <NumberField label="Height" value={widget.height} min={1} onChange={(height) => onChange({ height })} />
            <NumberField label="Rotation" value={widget.rotation} onChange={(rotation) => onChange({ rotation })} />
            <NumberField label="Layer" value={widget.zIndex} onChange={(zIndex) => onChange({ zIndex })} />
          </div>
          <Toggle label="Visible" value={widget.visible !== false} onChange={(visible) => onChange({ visible })} />
          <Toggle label="Locked" value={widget.locked === true} onChange={(locked) => onChange({ locked })} />
        </Section>

        <Section title="Content & style">
          {textTypes.includes(type) && (
            <Field label={type === 'TEXT' ? 'Text' : 'Button text'}>
              <Input
                value={stringValue(widget.config.text)}
                onChange={(event) => onConfigChange({ text: event.target.value })}
                className="h-8 border-slate-700 bg-[#0b1424] text-xs text-white"
              />
            </Field>
          )}

          {type === 'TEXT' && (
            <>
              <NumberField
                label="Font size"
                value={numberValue(widget.config.fontSize, 16)}
                min={1}
                onChange={(fontSize) => onConfigChange({ fontSize })}
              />
              <ColorField
                label="Text color"
                value={stringValue(widget.config.color, '#f8fafc')}
                onChange={(color) => onConfigChange({ color })}
              />
              <Field label="Text alignment">
                <div className="grid grid-cols-3 overflow-hidden rounded-md border border-slate-700 bg-[#0b1424]">
                  {[
                    { value: 'left', label: 'Căn trái', icon: AlignLeft },
                    { value: 'center', label: 'Căn giữa', icon: AlignCenter },
                    { value: 'right', label: 'Căn phải', icon: AlignRight },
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
                        className={`grid h-8 place-items-center border-r border-slate-700 last:border-r-0 ${active ? 'bg-blue-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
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
              <Field label="Variant">
                <Select
                  value={stringValue(widget.config.variant, 'primary')}
                  onValueChange={(variant) => onConfigChange({ variant })}
                >
                  <SelectTrigger className="h-8 border-slate-700 bg-[#0b1424] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="primary">Primary</SelectItem>
                    <SelectItem value="secondary">Secondary</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Toggle
                label="Disabled"
                value={widget.config.disabled === true}
                onChange={(disabled) => onConfigChange({ disabled })}
              />
            </>
          )}

          {type === 'IMAGE' && (
            <>
              {typeof widget.config.src === 'string' && widget.config.src && (
                <img
                  src={resolveApiAssetUrl(widget.config.src)}
                  alt="Widget preview"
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
                className="h-8 w-full gap-2 border-slate-700 bg-[#0b1424] text-xs"
                disabled={uploadingImage || !onImageUpload}
                onClick={() => imageInputRef.current?.click()}
              >
                {uploadingImage ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}
                {uploadingImage ? 'Đang tải ảnh…' : 'Tải ảnh từ máy'}
              </Button>
              {uploadError && (
                <p role="alert" className="text-[11px] text-rose-400">
                  {uploadError}
                </p>
              )}
              <Field label="Image URL">
                <Input
                  value={stringValue(widget.config.src)}
                  onChange={(event) => onConfigChange({ src: event.target.value })}
                  className="h-8 border-slate-700 bg-[#0b1424] text-xs text-white"
                />
              </Field>
              <Field label="Object fit">
                <Select
                  value={stringValue(widget.config.objectFit, 'contain')}
                  onValueChange={(objectFit) => onConfigChange({ objectFit })}
                >
                  <SelectTrigger className="h-8 border-slate-700 bg-[#0b1424] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="contain">Contain</SelectItem>
                    <SelectItem value="cover">Cover</SelectItem>
                    <SelectItem value="fill">Fill</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </>
          )}

          {(type === 'RECTANGLE' || type === 'ELLIPSE' || type === 'LINE') && (
            <>
              {type !== 'LINE' && (
                <ColorField
                  label="Fill"
                  value={stringValue(widget.config.fill, '#1e293b')}
                  onChange={(fill) => onConfigChange({ fill })}
                />
              )}
              <ColorField
                label="Stroke"
                value={stringValue(widget.config.stroke, '#64748b')}
                onChange={(stroke) => onConfigChange({ stroke })}
              />
              <NumberField
                label="Stroke width"
                value={numberValue(widget.config.strokeWidth, 1)}
                min={1}
                onChange={(strokeWidth) => onConfigChange({ strokeWidth })}
              />
            </>
          )}

          {(type === 'INDICATOR' || type === 'LED') && (
            <>
              <Field label="Label">
                <Input
                  value={stringValue(widget.config.label)}
                  onChange={(event) => onConfigChange({ label: event.target.value })}
                  className="h-8 border-slate-700 bg-[#0b1424] text-xs text-white"
                />
              </Field>
              <Toggle
                label="Active"
                value={widget.config.state === 'on'}
                onChange={(active) => onConfigChange({ state: active ? 'on' : 'off' })}
              />
              <ColorField
                label="On color"
                value={stringValue(widget.config.colorOn, '#22c55e')}
                onChange={(colorOn) => onConfigChange({ colorOn })}
              />
              <ColorField
                label="Off color"
                value={stringValue(widget.config.colorOff, '#475569')}
                onChange={(colorOff) => onConfigChange({ colorOff })}
              />
            </>
          )}

          {type === 'GAUGE' && (
            <>
              <NumberField
                label="Value"
                value={numberValue(widget.config.value, 0)}
                onChange={(value) => onConfigChange({ value })}
              />
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label="Min"
                  value={numberValue(widget.config.min, 0)}
                  onChange={(min) => onConfigChange({ min })}
                />
                <NumberField
                  label="Max"
                  value={numberValue(widget.config.max, 100)}
                  onChange={(max) => onConfigChange({ max })}
                />
              </div>
              <Field label="Unit">
                <Input
                  value={stringValue(widget.config.unit)}
                  onChange={(event) => onConfigChange({ unit: event.target.value })}
                  className="h-8 border-slate-700 bg-[#0b1424] text-xs text-white"
                />
              </Field>
            </>
          )}

          {type === 'CHART' && (
            <ColorField
              label="Line color"
              value={stringValue(widget.config.color, '#38bdf8')}
              onChange={(color) => onConfigChange({ color })}
            />
          )}

          {type === 'NUMERIC_VALUE' && (
            <>
              <Field label="Label">
                <Input
                  value={stringValue(widget.config.label)}
                  onChange={(event) => onConfigChange({ label: event.target.value })}
                  className="h-8 border-slate-700 bg-[#0b1424] text-xs text-white"
                />
              </Field>
              <NumberField
                label="Value"
                value={numberValue(widget.config.value, 0)}
                onChange={(value) => onConfigChange({ value })}
              />
              <Field label="Unit">
                <Input
                  value={stringValue(widget.config.unit)}
                  onChange={(event) => onConfigChange({ unit: event.target.value })}
                  className="h-8 border-slate-700 bg-[#0b1424] text-xs text-white"
                />
              </Field>
              <Field label="Trend">
                <Input
                  value={stringValue(widget.config.trend)}
                  onChange={(event) => onConfigChange({ trend: event.target.value })}
                  placeholder="+12%"
                  className="h-8 border-slate-700 bg-[#0b1424] text-xs text-white"
                />
              </Field>
            </>
          )}

          {(type === 'PANEL' || type === 'GROUP') && (
            <>
              <Field label="Title">
                <Input
                  value={stringValue(widget.config.title)}
                  onChange={(event) => onConfigChange({ title: event.target.value })}
                  className="h-8 border-slate-700 bg-[#0b1424] text-xs text-white"
                />
              </Field>
              <ColorField
                label="Background"
                value={stringValue(widget.config.background, '#ffffff')}
                onChange={(background) => onConfigChange({ background })}
              />
              <ColorField
                label="Border"
                value={stringValue(widget.config.borderColor, '#dbe3ef')}
                onChange={(borderColor) => onConfigChange({ borderColor })}
              />
              <NumberField
                label="Corner radius"
                value={numberValue(widget.config.radius, 12)}
                min={0}
                onChange={(radius) => onConfigChange({ radius })}
              />
              <Toggle
                label="Shadow"
                value={widget.config.shadow !== false}
                onChange={(shadow) => onConfigChange({ shadow })}
              />
            </>
          )}

          {['PROGRESS_BAR', 'TANK', 'SLIDER', 'NUMERIC_INPUT'].includes(type) && (
            <>
              <Field label="Label">
                <Input
                  value={stringValue(widget.config.label)}
                  onChange={(event) => onConfigChange({ label: event.target.value })}
                  className="h-8 border-slate-700 bg-[#0b1424] text-xs text-white"
                />
              </Field>
              <NumberField
                label="Value"
                value={numberValue(widget.config.value, 0)}
                onChange={(value) => onConfigChange({ value })}
              />
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label="Min"
                  value={numberValue(widget.config.min, 0)}
                  onChange={(min) => onConfigChange({ min })}
                />
                <NumberField
                  label="Max"
                  value={numberValue(widget.config.max, 100)}
                  onChange={(max) => onConfigChange({ max })}
                />
              </div>
              <Field label="Unit">
                <Input
                  value={stringValue(widget.config.unit)}
                  onChange={(event) => onConfigChange({ unit: event.target.value })}
                  className="h-8 border-slate-700 bg-[#0b1424] text-xs text-white"
                />
              </Field>
            </>
          )}

          {['ALARM_LIST', 'TAG_TABLE', 'REALTIME_TREND'].includes(type) && (
            <Field label="Title">
              <Input
                value={stringValue(widget.config.title)}
                onChange={(event) => onConfigChange({ title: event.target.value })}
                className="h-8 border-slate-700 bg-[#0b1424] text-xs text-white"
              />
            </Field>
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
              Thuộc tính riêng của widget này có thể chỉnh trong JSON.
            </p>
          )}
        </Section>
      </div>
    </aside>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="border-b border-slate-800 pb-2 font-semibold text-slate-200">{title}</h3>
      {children}
    </section>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="font-medium text-slate-400">{label}</span>
      {children}
    </label>
  )
}

function NumberField({
  label,
  value,
  min,
  onChange,
}: {
  label: string
  value: number
  min?: number
  onChange: (value: number) => void
}) {
  return (
    <Field label={label}>
      <Input
        type="number"
        min={min}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-8 border-slate-700 bg-[#0b1424] text-xs text-white"
      />
    </Field>
  )
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <Field label={label}>
      <div className="flex gap-2">
        <input
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-8 w-9 rounded border border-slate-700 bg-[#0b1424] p-1"
        />
        <Input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-8 border-slate-700 bg-[#0b1424] font-mono text-xs text-white"
        />
      </div>
    </Field>
  )
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex items-center justify-between text-slate-300">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        onClick={() => onChange(!value)}
        className={`relative h-5 w-9 rounded-full ${value ? 'bg-blue-600' : 'bg-slate-700'}`}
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
