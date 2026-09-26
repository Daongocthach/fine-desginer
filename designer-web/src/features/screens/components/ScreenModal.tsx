import { useState, type FormEvent } from 'react'
import { Compass, Monitor } from 'lucide-react'
import type { Screen, ScreenPayload } from '../screen.types'
import { RESOLUTION_OPTIONS } from '../screen-defaults'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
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

interface ScreenModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  screenToEdit: Screen | null
  onSave: (payload: ScreenPayload, screenId?: string) => Promise<void>
  screenWidth: number
  screenHeight: number
}

export default function ScreenModal({
  open,
  onOpenChange,
  projectId,
  screenToEdit,
  onSave,
  screenWidth,
  screenHeight,
}: ScreenModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-white border-slate-200 text-slate-900 p-6 dark:bg-[#09101d] dark:border-slate-800 dark:text-slate-100">
        {open && (
          <ScreenModalForm
            key={screenToEdit?.id || 'new-screen'}
            projectId={projectId}
            screenToEdit={screenToEdit}
            onSave={onSave}
            screenWidth={screenWidth}
            screenHeight={screenHeight}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ScreenModalForm({
  projectId,
  screenToEdit,
  onSave,
  onClose,
  screenWidth,
  screenHeight,
}: {
  projectId: string
  screenToEdit: Screen | null
  onSave: (payload: ScreenPayload, screenId?: string) => Promise<void>
  onClose: () => void
  screenWidth: number
  screenHeight: number
}) {
  const isEdit = Boolean(screenToEdit?.id)
  const initialWidth = screenToEdit?.width ?? screenWidth
  const initialHeight = screenToEdit?.height ?? screenHeight
  const initialMatchedOpt = RESOLUTION_OPTIONS.find((opt) => opt.width === initialWidth && opt.height === initialHeight)
  const defaultResName =
    screenToEdit?.config?.resolutionName || initialMatchedOpt?.label || `${initialWidth} × ${initialHeight}`

  const [name, setName] = useState(screenToEdit?.name ?? '')
  const [background, setBackground] = useState(screenToEdit?.background || '#ffffff')
  const [resolutionName, setResolutionName] = useState(defaultResName)
  const [width, setWidth] = useState(initialWidth)
  const [height, setHeight] = useState(initialHeight)

  const [description, setDescription] = useState(screenToEdit?.description || '')
  const [showInNavigation, setShowInNavigation] = useState(
    screenToEdit ? screenToEdit.type !== 'POPUP' && screenToEdit.config?.showInNavigation !== false : true,
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleResolutionChange = (val: string) => {
    setResolutionName(val)
    const matched = RESOLUTION_OPTIONS.find((opt) => opt.label === val)
    if (matched) {
      setWidth(matched.width)
      setHeight(matched.height)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Vui lòng nhập tên màn hình.')
      return
    }

    setSaving(true)
    setError('')

    const payload: ScreenPayload = {
      projectId,
      name: name.trim(),
      description: description.trim() || undefined,
      background: background.trim() || '#ffffff',
      type: screenToEdit?.type || 'PAGE',
      width,
      height,
      isStartup: screenToEdit?.isStartup ?? false,
      config: {
        ...(screenToEdit?.config || {}),
        resolutionName,
        showInNavigation,
      },
    }

    try {
      await onSave(payload, screenToEdit?.id ? screenToEdit.id : undefined)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu màn hình.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
          {isEdit ? 'Chỉnh sửa màn hình' : 'Tạo màn hình mới'}
        </DialogTitle>
        <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
          {isEdit ? 'Cập nhật tên và mô tả cho màn hình HMI.' : 'Thêm một màn hình mới vào dự án của bạn.'}
        </DialogDescription>
      </DialogHeader>

      {error && (
        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Screen Name */}
      <div className="space-y-1.5">
        <Label variant="small" required>
          Tên màn hình
        </Label>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ví dụ: 005 - Giám sát động cơ"
          required
        />
      </div>

      {/* Resolution */}
      <div className="space-y-1.5">
        <Label variant="small" className="flex items-center gap-1.5">
          <Monitor size={14} className="text-slate-400" />
          <span>Độ phân giải (Resolution)</span>
        </Label>
        <Select value={resolutionName} onValueChange={handleResolutionChange}>
          <SelectTrigger className="h-9 text-xs bg-white border-slate-300 text-slate-800 dark:bg-[#080e1a] dark:border-slate-800 dark:text-slate-200">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="bg-white border-slate-200 text-slate-850 dark:bg-[#0c1628] dark:border-slate-700 text-xs">
            <SelectGroup>
              <SelectLabel className="text-[10px] uppercase tracking-wider text-slate-400 font-bold px-2 py-1">
                Desktop / HMI
              </SelectLabel>
              {RESOLUTION_OPTIONS.filter((opt) => opt.category === 'desktop').map((opt) => (
                <SelectItem key={opt.label} value={opt.label}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectGroup>
            <SelectSeparator className="my-1 bg-slate-100 dark:bg-slate-800" />
            <SelectGroup>
              <SelectLabel className="text-[10px] uppercase tracking-wider text-slate-400 font-bold px-2 py-1">
                Tablet
              </SelectLabel>
              {RESOLUTION_OPTIONS.filter((opt) => opt.category === 'tablet').map((opt) => (
                <SelectItem key={opt.label} value={opt.label}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectGroup>
            <SelectSeparator className="my-1 bg-slate-100 dark:bg-slate-800" />
            <SelectGroup>
              <SelectLabel className="text-[10px] uppercase tracking-wider text-slate-400 font-bold px-2 py-1">
                Mobile
              </SelectLabel>
              {RESOLUTION_OPTIONS.filter((opt) => opt.category === 'mobile').map((opt) => (
                <SelectItem key={opt.label} value={opt.label}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      {/* Description */}
      <div className="space-y-1.5">
        <Label variant="small">Mô tả</Label>
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Mô tả chức năng màn hình..."
          rows={2}
          className="text-xs resize-none"
        />
      </div>

      {/* Background Color */}
      <div className="space-y-1.5">
        <Label variant="small">Màu nền</Label>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={toHexColor(background, '#ffffff')}
            onChange={(e) => setBackground(e.target.value)}
            className="h-8 w-9 cursor-pointer rounded-md border border-input bg-background p-1"
            aria-label="Chọn màu nền màn hình"
          />
          <Input
            value={background}
            onChange={(e) => setBackground(e.target.value)}
            placeholder="#ffffff"
            className="h-8 flex-1 text-xs font-mono"
          />
        </div>
      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-md border border-border bg-card p-3">
        <Checkbox
          checked={showInNavigation}
          onCheckedChange={(checked) => setShowInNavigation(checked === true)}
          className="mt-0.5"
        />
        <span className="space-y-0.5">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Compass size={13} className="text-emerald-500 dark:text-emerald-400" /> Cho phép dùng làm đích điều hướng
          </span>
          <span className="block text-[11px] leading-relaxed text-muted-foreground">
            Screen này sẽ được đánh dấu trong cây để người thiết kế biết có thể navigation tới.
          </span>
        </span>
      </label>

      <DialogFooter className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2 dark:border-slate-800">
        <Button
          type="button"
          variant="ghost"
          onClick={onClose}
          disabled={saving}
          className="h-8 text-xs text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          Hủy
        </Button>
        <Button
          type="submit"
          disabled={saving}
          className="h-8 text-xs font-semibold bg-primary hover:bg-primary/90 text-white"
        >
          {saving ? 'Đang lưu...' : isEdit ? 'Cập nhật' : 'Tạo màn hình'}
        </Button>
      </DialogFooter>
    </form>
  )
}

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
