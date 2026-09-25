import { useState } from 'react'
import { FileText, LayoutGrid, Monitor, Save, Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/sonner'
import type { Project } from '@/features/projects/project.types'
import { useProjectMutations } from '@/features/projects/use-projects'
import { cn } from '@/lib/utils'

export interface ProjectSettingsTabProps {
  project: Project
  onSaved: (project: Project) => void
}

const RESOLUTION_PRESETS = [
  { label: '1920 × 1080', width: 1920, height: 1080, note: 'Full HD' },
  { label: '1366 × 768', width: 1366, height: 768, note: 'Laptop HD' },
  { label: '2560 × 1440', width: 2560, height: 1440, note: '2K QHD' },
  { label: '3840 × 2160', width: 3840, height: 2160, note: '4K HMI' },
]

export default function ProjectSettingsTab({ project, onSaved }: ProjectSettingsTabProps) {
  const [prevProject, setPrevProject] = useState(project)
  const [name, setName] = useState(project.name || '')
  const [description, setDescription] = useState(project.description || '')
  const [width, setWidth] = useState(String(project.screenWidth || 1920))
  const [height, setHeight] = useState(String(project.screenHeight || 1080))
  const { update } = useProjectMutations()
  const saving = update.isPending

  if (project !== prevProject) {
    setPrevProject(project)
    setName(project.name || '')
    setDescription(project.description || '')
    setWidth(String(project.screenWidth || 1920))
    setHeight(String(project.screenHeight || 1080))
  }

  const handleApplyPreset = (w: number, h: number) => {
    setWidth(String(w))
    setHeight(String(h))
  }

  const handleSave = async () => {
    const trimmedName = name.trim()
    if (!trimmedName) {
      toast.error('Tên dự án không được để trống.')
      return
    }

    const screenWidth = Number(width)
    const screenHeight = Number(height)
    if (!Number.isInteger(screenWidth) || !Number.isInteger(screenHeight) || screenWidth < 320 || screenHeight < 240) {
      toast.error('Kích thước màn hình phải là số nguyên (tối thiểu 320 × 240).')
      return
    }

    try {
      const next = await update.mutateAsync({
        id: project.id,
        payload: {
          name: trimmedName,
          description: description.trim() || undefined,
          screenWidth,
          screenHeight,
        },
      })
      onSaved(next)
      toast.success('Đã lưu các thay đổi cài đặt dự án thành công!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu cài đặt dự án.')
    }
  }

  const currentW = Number(width) || 0
  const currentH = Number(height) || 0
  const aspectRatio = currentW > 0 && currentH > 0 ? (currentW / currentH).toFixed(2) : '-'

  const hasChanges =
    name !== (project.name || '') ||
    description !== (project.description || '') ||
    width !== String(project.screenWidth || 1920) ||
    height !== String(project.screenHeight || 1080)

  return (
    <div className="flex h-full flex-col">
      {/* Header Panel */}
      <div className="flex h-12 items-center justify-between border-b border-slate-200/80 bg-slate-50/50 px-3.5 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <div className="flex items-center gap-2">
          <Settings2 size={15} className="text-blue-600 dark:text-blue-400" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white">Cài đặt dự án</span>
        </div>
        <Button
          size="sm"
          onClick={() => void handleSave()}
          disabled={saving || !hasChanges}
          className="h-7 gap-1 px-2.5 text-xs shadow-xs"
        >
          <Save size={12} />
          <span>{saving ? 'Đang lưu…' : 'Lưu cài đặt'}</span>
        </Button>
      </div>

      {/* Main Content - Only Editable Fields */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5 pb-8 sm:pb-10 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))]">
        {/* Section 1: Editable Project Info */}
        <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/40 p-3 dark:border-slate-800/80 dark:bg-[#0c1527]/40">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <FileText size={14} className="text-blue-600 dark:text-blue-400" />
            <span>Thông tin dự án</span>
          </div>

          <div className="space-y-2.5">
            <label className="block space-y-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
              <span>Tên dự án *</span>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nhập tên dự án..."
                className="h-8 border-slate-200/90 bg-white text-xs text-slate-900 dark:border-slate-800 dark:bg-[#09101d] dark:text-slate-100"
              />
            </label>

            <label className="block space-y-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
              <span>Mô tả</span>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mô tả mục đích, dây chuyền hoặc quy trình dự án..."
                rows={3}
                className="resize-none border-slate-200/90 bg-white text-xs text-slate-900 dark:border-slate-800 dark:bg-[#09101d] dark:text-slate-100"
              />
            </label>
          </div>
        </div>

        {/* Section 2: Editable Canvas Resolution */}
        <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/40 p-3 dark:border-slate-800/80 dark:bg-[#0c1527]/40">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <Monitor size={14} className="text-blue-600 dark:text-blue-400" />
              <span>Độ phân giải Canvas</span>
            </span>
            <span className="rounded bg-slate-200/70 px-1.5 py-0.2 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-400">
              {aspectRatio}:1
            </span>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            Kích thước khung mặc định khi tạo mới các màn hình giao diện SCADA.
          </p>

          {/* Quick Presets */}
          <div className="space-y-1 pt-1">
            <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <LayoutGrid size={11} />
              <span>Kích thước chuẩn</span>
            </span>
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              {RESOLUTION_PRESETS.map((preset) => {
                const isSelected = Number(width) === preset.width && Number(height) === preset.height
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => handleApplyPreset(preset.width, preset.height)}
                    className={cn(
                      'rounded-lg border p-2 text-left transition-all',
                      isSelected
                        ? 'border-blue-500 bg-blue-50/70 shadow-xs dark:border-blue-500 dark:bg-blue-950/40'
                        : 'border-slate-200/80 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-[#09101d] dark:hover:border-slate-700',
                    )}
                  >
                    <p className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      {preset.label}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">{preset.note}</p>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Custom Width / Height Inputs */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
            <label className="block space-y-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
              <span>Rộng (px)</span>
              <Input
                type="number"
                min={320}
                max={16384}
                value={width}
                onChange={(e) => setWidth(e.target.value)}
                className="h-8 border-slate-200/90 bg-white font-mono text-xs dark:border-slate-800 dark:bg-[#09101d]"
              />
            </label>

            <label className="block space-y-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
              <span>Cao (px)</span>
              <Input
                type="number"
                min={240}
                max={16384}
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                className="h-8 border-slate-200/90 bg-white font-mono text-xs dark:border-slate-800 dark:bg-[#09101d]"
              />
            </label>
          </div>
        </div>

        {/* Save button at bottom */}
        <Button
          onClick={() => void handleSave()}
          disabled={saving || !hasChanges}
          className="h-8 w-full gap-1.5 text-xs shadow-xs"
        >
          <Save size={13} />
          <span>{saving ? 'Đang lưu cài đặt…' : 'Lưu tất cả thay đổi'}</span>
        </Button>
      </div>
    </div>
  )
}
