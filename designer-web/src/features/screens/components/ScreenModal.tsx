import { useState, type FormEvent } from 'react'
import { FileText, Layers, Monitor, Home } from 'lucide-react'
import type { Screen, ScreenPayload, ScreenType } from '../screen.types'
import { RESOLUTION_OPTIONS, FOLDER_OPTIONS } from '../screen-defaults'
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
import { Checkbox } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

interface ScreenModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  screenToEdit: Screen | null
  onSave: (payload: ScreenPayload, screenId?: string) => Promise<void>
}

export default function ScreenModal({ open, onOpenChange, projectId, screenToEdit, onSave }: ScreenModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-[#09101d] border-slate-800 text-slate-100 p-6">
        {open && (
          <ScreenModalForm
            key={
              screenToEdit?.id
                ? screenToEdit.id
                : `new-${screenToEdit?.config?.folder || 'Main'}-${screenToEdit?.type || 'PAGE'}`
            }
            projectId={projectId}
            screenToEdit={screenToEdit}
            onSave={onSave}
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
}: {
  projectId: string
  screenToEdit: Screen | null
  onSave: (payload: ScreenPayload, screenId?: string) => Promise<void>
  onClose: () => void
}) {
  const isEdit = Boolean(screenToEdit?.id)
  const [name, setName] = useState(screenToEdit?.name ?? '')
  const [type, setType] = useState<ScreenType>((screenToEdit?.type as ScreenType) || 'PAGE')
  const [folder, setFolder] = useState(screenToEdit?.config?.folder || 'Main')
  const availableFolders = [...FOLDER_OPTIONS, ...(folder && !FOLDER_OPTIONS.includes(folder) ? [folder] : [])]

  const initialResIdx = screenToEdit
    ? RESOLUTION_OPTIONS.findIndex((r) => r.width === screenToEdit.width && r.height === screenToEdit.height)
    : 0
  const [resolutionIndex, setResolutionIndex] = useState(initialResIdx >= 0 ? initialResIdx : 0)
  const [description, setDescription] = useState(screenToEdit?.description || '')
  const [isStartup, setIsStartup] = useState(screenToEdit?.isStartup || false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Vui lòng nhập tên màn hình.')
      return
    }

    setSaving(true)
    setError('')

    const res = RESOLUTION_OPTIONS[resolutionIndex] || RESOLUTION_OPTIONS[0]
    const payload: ScreenPayload = {
      projectId,
      name: name.trim(),
      description: description.trim() || undefined,
      type,
      width: res.width,
      height: res.height,
      isStartup,
      config: {
        ...(screenToEdit?.config || {}),
        folder,
        resolutionName: res.label,
      },
    }

    try {
      await onSave(payload, screenToEdit?.id)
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
        <DialogTitle className="text-lg font-bold text-white tracking-tight">
          {isEdit ? 'Chỉnh sửa màn hình' : 'Tạo màn hình mới'}
        </DialogTitle>
        <DialogDescription className="text-xs text-slate-400">
          {isEdit
            ? 'Cập nhật thuộc tính và thông số kỹ thuật cho màn hình HMI.'
            : 'Thêm một màn hình mới vào dự án của bạn.'}
        </DialogDescription>
      </DialogHeader>

      {error && (
        <div className="p-2.5 rounded-lg bg-rose-950/50 border border-rose-800 text-xs text-rose-300">{error}</div>
      )}

      {/* Screen Name */}
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-slate-300">
          Tên màn hình <span className="text-rose-400">*</span>
        </label>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ví dụ: 005 - Cooling Control"
          className="h-9 text-xs bg-[#0b1424] border-slate-700/80 text-white"
          required
        />
      </div>

      {/* Screen Type & Folder */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">Loại màn hình</label>
          <Select value={type} onValueChange={(val: ScreenType) => setType(val)}>
            <SelectTrigger className="h-9 text-xs bg-[#0b1424] border-slate-700/80">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-[#0c1628] border-slate-700 text-xs">
              <SelectItem value="PAGE">
                <div className="flex items-center gap-2">
                  <FileText size={14} className="text-blue-400" />
                  <span>Page</span>
                </div>
              </SelectItem>
              <SelectItem value="POPUP">
                <div className="flex items-center gap-2">
                  <Layers size={14} className="text-purple-400" />
                  <span>Popup</span>
                </div>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">Thư mục cha</label>
          <Select value={folder} onValueChange={setFolder}>
            <SelectTrigger className="h-9 text-[11px] bg-[#0b1424] border-slate-700/80">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-[#0c1628] border-slate-700 text-[11px]">
              {availableFolders.map((f) => (
                <SelectItem key={f} value={f}>
                  {f}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Resolution */}
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-slate-300 flex items-center gap-1">
          <Monitor size={13} className="text-slate-400" />
          <span>Độ phân giải</span>
        </label>
        <Select value={String(resolutionIndex)} onValueChange={(val) => setResolutionIndex(Number(val))}>
          <SelectTrigger className="h-9 text-[11px] bg-[#0b1424] border-slate-700/80">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="bg-[#0c1628] border-slate-700 text-[11px]">
            {RESOLUTION_OPTIONS.map((opt, idx) => (
              <SelectItem key={opt.label} value={String(idx)}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Startup Checkbox */}
      <div className="pt-2 border-t border-slate-800">
        <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer hover:text-white select-none">
          <Checkbox checked={isStartup} onCheckedChange={(checked) => setIsStartup(checked === true)} />
          <Home size={14} className="text-blue-400 shrink-0" />
          <span>Đặt làm màn hình khởi động (Startup screen)</span>
        </label>
      </div>

      {/* Description */}
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-slate-300">Mô tả</label>
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Mô tả chức năng màn hình..."
          rows={2}
          className="text-xs bg-[#0b1424] border-slate-700/80 text-white resize-none"
        />
      </div>

      <DialogFooter className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={onClose}
          disabled={saving}
          className="h-8 text-xs text-slate-400 hover:text-white"
        >
          Hủy
        </Button>
        <Button
          type="submit"
          disabled={saving}
          className="h-8 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white"
        >
          {saving ? 'Đang lưu...' : isEdit ? 'Cập nhật' : 'Tạo màn hình'}
        </Button>
      </DialogFooter>
    </form>
  )
}
