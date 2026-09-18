import { useState, type FormEvent } from 'react'
import { FileText, Layers, Monitor, Home, Menu, Lock } from 'lucide-react'
import type { Screen, ScreenPayload, ScreenStatus, ScreenType } from '../screen.types'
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
            key={screenToEdit?.id ?? 'new'}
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
  const [name, setName] = useState(screenToEdit?.name ?? '')
  const [type, setType] = useState<ScreenType>((screenToEdit?.type as ScreenType) || 'PAGE')
  const [folder, setFolder] = useState(screenToEdit?.config?.folder || 'Main')
  const [status, setStatus] = useState<ScreenStatus>(screenToEdit?.config?.status || 'ACTIVE')

  const initialResIdx = screenToEdit
    ? RESOLUTION_OPTIONS.findIndex((r) => r.width === screenToEdit.width && r.height === screenToEdit.height)
    : 0
  const [resolutionIndex, setResolutionIndex] = useState(initialResIdx >= 0 ? initialResIdx : 0)
  const [description, setDescription] = useState(screenToEdit?.description || '')
  const [isStartup, setIsStartup] = useState(screenToEdit?.isStartup || false)
  const [showInNav, setShowInNav] = useState(screenToEdit?.config?.showInNavigation ?? true)
  const [requireAuth, setRequireAuth] = useState(screenToEdit?.config?.requireAuth ?? false)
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
        status,
        showInNavigation: showInNav,
        requireAuth,
        resolutionName: res.label,
        customId: screenToEdit?.config?.customId || `SCR-${Math.floor(100 + Math.random() * 900)}`,
        lastUpdatedBy: 'Tran Ninh',
        createdBy: screenToEdit?.config?.createdBy || 'Tran Ninh',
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
          {screenToEdit ? 'Chỉnh sửa màn hình' : 'Tạo màn hình mới'}
        </DialogTitle>
        <DialogDescription className="text-xs text-slate-400">
          {screenToEdit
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
            <SelectTrigger className="h-9 text-xs bg-[#0b1424] border-slate-700/80">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-[#0c1628] border-slate-700 text-xs">
              {FOLDER_OPTIONS.map((f) => (
                <SelectItem key={f} value={f}>
                  📁 {f}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Resolution & Status */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300 flex items-center gap-1">
            <Monitor size={13} className="text-slate-400" />
            <span>Độ phân giải</span>
          </label>
          <Select value={String(resolutionIndex)} onValueChange={(val) => setResolutionIndex(Number(val))}>
            <SelectTrigger className="h-9 text-xs bg-[#0b1424] border-slate-700/80">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-[#0c1628] border-slate-700 text-xs">
              {RESOLUTION_OPTIONS.map((opt, idx) => (
                <SelectItem key={opt.label} value={String(idx)}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">Trạng thái</label>
          <Select value={status} onValueChange={(val: ScreenStatus) => setStatus(val)}>
            <SelectTrigger className="h-9 text-xs bg-[#0b1424] border-slate-700/80">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-[#0c1628] border-slate-700 text-xs">
              <SelectItem value="ACTIVE">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span>Active</span>
                </div>
              </SelectItem>
              <SelectItem value="WARNING">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  <span>Warning</span>
                </div>
              </SelectItem>
              <SelectItem value="OFFLINE">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  <span>Offline</span>
                </div>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Checkboxes */}
      <div className="pt-2 border-t border-slate-800 space-y-2">
        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer hover:text-white">
          <input
            type="checkbox"
            checked={isStartup}
            onChange={(e) => setIsStartup(e.target.checked)}
            className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-blue-500 h-4 w-4"
          />
          <Home size={14} className="text-blue-400" />
          <span>Đặt làm màn hình khởi động (Startup screen)</span>
        </label>

        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer hover:text-white">
          <input
            type="checkbox"
            checked={showInNav}
            onChange={(e) => setShowInNav(e.target.checked)}
            className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-blue-500 h-4 w-4"
          />
          <Menu size={14} className="text-slate-400" />
          <span>Hiển thị trong menu điều hướng</span>
        </label>

        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer hover:text-white">
          <input
            type="checkbox"
            checked={requireAuth}
            onChange={(e) => setRequireAuth(e.target.checked)}
            className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-blue-500 h-4 w-4"
          />
          <Lock size={14} className="text-slate-400" />
          <span>Yêu cầu xác thực đăng nhập để truy cập</span>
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
          {saving ? 'Đang lưu...' : screenToEdit ? 'Cập nhật' : 'Tạo màn hình'}
        </Button>
      </DialogFooter>
    </form>
  )
}
