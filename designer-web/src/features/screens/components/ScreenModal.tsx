import { useState, type FormEvent } from 'react'
import { Compass, Monitor } from 'lucide-react'
import type { Screen, ScreenPayload } from '../screen.types'
import { RESOLUTION_OPTIONS } from '../screen-defaults'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ColorInput } from '@/components/ui/color-input'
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
      <DialogContent className="max-w-lg border-slate-200 bg-white p-6 text-slate-900 dark:border-slate-800 dark:bg-[#09101d] dark:text-slate-100">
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
  const initialMatchedOption = RESOLUTION_OPTIONS.find(
    (option) => option.width === initialWidth && option.height === initialHeight,
  )
  const [name, setName] = useState(screenToEdit?.name ?? '')
  const [background, setBackground] = useState(screenToEdit?.background || '#ffffff')
  const [resolutionName, setResolutionName] = useState(
    screenToEdit?.config?.resolutionName || initialMatchedOption?.label || `${initialWidth} × ${initialHeight}`,
  )
  const [width, setWidth] = useState(initialWidth)
  const [height, setHeight] = useState(initialHeight)
  const [description, setDescription] = useState(screenToEdit?.description || '')
  const [showInNavigation, setShowInNavigation] = useState(screenToEdit?.config?.showInNavigation !== false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleResolutionChange = (value: string) => {
    setResolutionName(value)
    const matched = RESOLUTION_OPTIONS.find((option) => option.label === value)
    if (matched) {
      setWidth(matched.width)
      setHeight(matched.height)
    }
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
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
      type: 'PAGE',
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
      await onSave(payload, screenToEdit?.id)
      onClose()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Không thể lưu màn hình.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
          {isEdit ? 'Chỉnh sửa màn hình' : 'Tạo màn hình mới'}
        </DialogTitle>
        <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
          Popup được tạo từ thư viện widget và đặt trực tiếp vào màn hình.
        </DialogDescription>
      </DialogHeader>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      <Input
        label="Tên màn hình"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Ví dụ: 005 - Giám sát động cơ"
        required
      />

      <Select value={resolutionName} onValueChange={handleResolutionChange}>
        <SelectTrigger
          label={
            <span className="inline-flex items-center gap-1.5">
              <Monitor size={13} aria-hidden="true" />
              Độ phân giải (Resolution)
            </span>
          }
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(['desktop', 'tablet', 'mobile'] as const).map((category, index) => (
            <SelectGroup key={category}>
              {index > 0 && <SelectSeparator />}
              <SelectLabel className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {category === 'desktop' ? 'Desktop / HMI' : category === 'tablet' ? 'Tablet' : 'Mobile'}
              </SelectLabel>
              {RESOLUTION_OPTIONS.filter((option) => option.category === category).map((option) => (
                <SelectItem key={option.label} value={option.label}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>

      <Textarea
        label="Mô tả"
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        placeholder="Mô tả chức năng màn hình..."
        rows={2}
        className="resize-none"
      />

      <ColorInput
        label="Màu nền"
        value={background}
        onValueChange={setBackground}
        placeholder="#ffffff"
        pickerAriaLabel="Chọn màu nền màn hình"
      />

      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-3">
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

      <DialogFooter className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
        <Button type="button" variant="ghost" onClick={onClose} disabled={saving} className="h-8 text-xs">
          Hủy
        </Button>
        <Button type="submit" disabled={saving} className="h-8 text-xs font-semibold">
          {saving ? 'Đang lưu...' : isEdit ? 'Cập nhật' : 'Tạo màn hình'}
        </Button>
      </DialogFooter>
    </form>
  )
}
