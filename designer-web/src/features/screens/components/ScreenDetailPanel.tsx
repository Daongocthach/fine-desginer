import { useState } from 'react'
import { ExternalLink, Pencil, Trash2, Calendar, Monitor } from 'lucide-react'
import type { Screen } from '../screen.types'
import { RESOLUTION_OPTIONS, formatScreenDate } from '../screen-defaults'
import ScreenPreview from './ScreenPreview'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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

interface ScreenDetailPanelProps {
  screen: Screen | null
  onOpenDesigner: (screen: Screen) => void
  onEditScreen: (screen: Screen) => void
  onDeleteScreen: (screen: Screen) => void
  onSaveQuickUpdate?: (updated: Screen) => Promise<void>
  embedded?: boolean
}

export default function ScreenDetailPanel({
  screen,
  onOpenDesigner,
  onEditScreen,
  onDeleteScreen,
  onSaveQuickUpdate,
  embedded = false,
}: ScreenDetailPanelProps) {
  if (!screen) {
    return (
      <div
        className={`flex flex-col items-center justify-center h-full p-8 text-muted-foreground text-center ${
          embedded ? 'bg-transparent' : 'rounded-2xl border border-border bg-card'
        }`}
      >
        <Monitor size={40} className="text-muted-foreground/60 mb-3" />
        <p className="text-sm font-semibold text-foreground">Chưa chọn màn hình</p>
        <p className="text-xs text-muted-foreground mt-1 max-w-xs">
          Chọn một màn hình trong danh sách để xem chi tiết, cấu hình và bản xem trước HMI.
        </p>
      </div>
    )
  }

  return (
    <ScreenDetailForm
      key={screen.id}
      screen={screen}
      onOpenDesigner={onOpenDesigner}
      onEditScreen={onEditScreen}
      onDeleteScreen={onDeleteScreen}
      onSaveQuickUpdate={onSaveQuickUpdate}
      embedded={embedded}
    />
  )
}

function ScreenDetailForm({
  screen,
  onOpenDesigner,
  onEditScreen,
  onDeleteScreen,
  onSaveQuickUpdate,
  embedded = false,
}: {
  screen: Screen
  onOpenDesigner: (screen: Screen) => void
  onEditScreen: (screen: Screen) => void
  onDeleteScreen: (screen: Screen) => void
  onSaveQuickUpdate?: (updated: Screen) => Promise<void>
  embedded?: boolean
}) {
  const [name, setName] = useState(screen.name)
  const initialOpt = RESOLUTION_OPTIONS.find((opt) => opt.width === screen.width && opt.height === screen.height)
  const [resolutionName, setResolutionName] = useState(
    screen.config?.resolutionName || initialOpt?.label || `${screen.width} × ${screen.height}`,
  )
  const [description, setDescription] = useState(screen.description || '')

  const handleFieldChange = async (key: string, value: string) => {
    if (!onSaveQuickUpdate) return
    const matchedResolution =
      key === 'resolutionName' ? RESOLUTION_OPTIONS.find((opt) => opt.label === value) : undefined

    const updated: Screen = {
      ...screen,
      name: key === 'name' ? value : name,
      description: key === 'description' ? value : description,
      width: matchedResolution ? matchedResolution.width : screen.width,
      height: matchedResolution ? matchedResolution.height : screen.height,
      config: {
        ...screen.config,
        resolutionName: key === 'resolutionName' ? value : resolutionName,
      },
    }
    await onSaveQuickUpdate(updated)
  }

  const dateInfo = formatScreenDate(screen.updatedAt || screen.createdAt)

  return (
    <div
      className={`flex flex-col h-full overflow-hidden ${
        embedded ? 'bg-transparent' : 'rounded-2xl border border-border bg-card shadow-sm'
      }`}
    >
      {/* Top Header */}
      <div className="p-3.5 border-b border-border bg-muted/40 backdrop-blur flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-foreground tracking-tight">Screen Details</h2>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Calendar size={13} className="text-slate-400" />
          <span>
            Updated:{' '}
            <strong className="text-slate-700 dark:text-slate-300 font-medium">
              {dateInfo.date} {dateInfo.time}
            </strong>
          </span>
        </div>
      </div>

      {/* Main Body (Scrollable) */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="space-y-1.5">
          <ScreenPreview screen={screen} showControls={false} onOpenDesigner={onOpenDesigner} />
        </div>

        {/* Basic Field: Screen Name */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Screen Name</label>
          <Input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => void handleFieldChange('name', name)}
            className="h-9 text-xs bg-white border-slate-300 hover:border-slate-400 text-slate-900 font-medium dark:bg-[#080e1a] dark:border-slate-800 dark:hover:border-slate-700 dark:text-white"
          />
        </div>

        <div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Monitor size={14} className="text-slate-400" />
              <span>Resolution</span>
            </label>
            <Select
              value={resolutionName}
              onValueChange={(val) => {
                setResolutionName(val)
                void handleFieldChange('resolutionName', val)
              }}
            >
              <SelectTrigger className="h-9 text-[11px] bg-white border-slate-300 text-slate-800 dark:bg-[#080e1a] dark:border-slate-800 dark:text-slate-200">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-white border-slate-200 text-slate-850 dark:bg-[#0c1628] dark:border-slate-700 text-[11px]">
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
        </div>

        {/* Description Field */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Description</label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={() => void handleFieldChange('description', description)}
            placeholder="Mô tả mục đích và chức năng của màn hình này..."
            rows={2}
            className="text-xs bg-white border-slate-300 hover:border-slate-400 text-slate-800 resize-none leading-relaxed dark:bg-[#080e1a] dark:border-slate-800 dark:hover:border-slate-700 dark:text-slate-200"
          />
        </div>
      </div>

      {/* Footer Action Buttons */}
      <div className="p-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2.5 shrink-0 dark:border-slate-800/80 dark:bg-[#070d18]">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            onClick={() => onOpenDesigner(screen)}
            className="h-9 gap-2 text-xs font-semibold bg-primary hover:bg-primary/90 text-white shadow-sm"
          >
            <ExternalLink size={14} />
            <span>Open Designer</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => onEditScreen(screen)}
            className="h-9 gap-1.5 text-xs bg-white border-slate-300 text-slate-700 hover:bg-slate-100 dark:bg-[#0b1324] dark:border-slate-700/80 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800"
          >
            <Pencil size={13} />
            <span>Edit</span>
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => onDeleteScreen(screen)}
          className="h-9 gap-1.5 text-xs bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100 hover:text-rose-700 dark:bg-rose-950/20 dark:border-rose-900/40 dark:text-rose-400 dark:hover:bg-rose-950/50 dark:hover:text-rose-300 dark:hover:border-rose-800"
        >
          <Trash2 size={13} className="text-rose-600 dark:text-rose-400" />
          <span>Delete</span>
        </Button>
      </div>
    </div>
  )
}
