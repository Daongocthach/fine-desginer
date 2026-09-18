import { useState } from 'react'
import {
  ExternalLink,
  Pencil,
  Trash2,
  Calendar,
  Monitor,
  Folder as FolderIcon,
  Home,
  FileText,
  Layers,
} from 'lucide-react'
import type { Screen } from '../screen.types'
import { RESOLUTION_OPTIONS, FOLDER_OPTIONS, formatScreenDate } from '../screen-defaults'
import ScadaFurnacePreview from './ScadaFurnacePreview'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

interface ScreenDetailPanelProps {
  screen: Screen | null
  viewMode: 'tree' | 'flat' | 'grid'
  onOpenDesigner: (screen: Screen) => void
  onEditScreen: (screen: Screen) => void
  onDeleteScreen: (screen: Screen) => void
  onSaveQuickUpdate?: (updated: Screen) => Promise<void>
  embedded?: boolean
}

export default function ScreenDetailPanel({
  screen,
  viewMode,
  onOpenDesigner,
  onEditScreen,
  onDeleteScreen,
  onSaveQuickUpdate,
  embedded = false,
}: ScreenDetailPanelProps) {
  if (!screen) {
    return (
      <div
        className={`flex flex-col items-center justify-center h-full p-8 text-slate-400 text-center ${
          embedded ? 'bg-transparent' : 'rounded-2xl border border-slate-800/80 bg-[#09101d]'
        }`}
      >
        <FileText size={40} className="text-slate-600 mb-3" />
        <p className="text-sm font-semibold text-slate-300">Chưa chọn màn hình</p>
        <p className="text-xs text-slate-500 mt-1 max-w-xs">
          Chọn một màn hình trong danh sách để xem chi tiết, cấu hình và bản xem trước HMI.
        </p>
      </div>
    )
  }

  return (
    <ScreenDetailForm
      key={screen.id}
      screen={screen}
      viewMode={viewMode}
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
  viewMode,
  onOpenDesigner,
  onEditScreen,
  onDeleteScreen,
  onSaveQuickUpdate,
  embedded = false,
}: {
  screen: Screen
  viewMode: 'tree' | 'flat' | 'grid'
  onOpenDesigner: (screen: Screen) => void
  onEditScreen: (screen: Screen) => void
  onDeleteScreen: (screen: Screen) => void
  onSaveQuickUpdate?: (updated: Screen) => Promise<void>
  embedded?: boolean
}) {
  const [name, setName] = useState(screen.name)
  const [resolutionName, setResolutionName] = useState(
    screen.config?.resolutionName || `${screen.width} x ${screen.height} (Full HD)`,
  )
  const [parentFolder, setParentFolder] = useState(screen.config?.folder || 'Main')
  const [description, setDescription] = useState(screen.description || '')
  const [isStartup, setIsStartup] = useState(screen.isStartup)

  const handleFieldChange = async (key: string, value: string | boolean) => {
    if (!onSaveQuickUpdate) return
    const updated: Screen = {
      ...screen,
      name: key === 'name' ? (value as string) : name,
      description: key === 'description' ? (value as string) : description,
      isStartup: key === 'isStartup' ? (value as boolean) : isStartup,
      config: {
        ...screen.config,
        folder: key === 'parentFolder' ? (value as string) : parentFolder,
        resolutionName: key === 'resolutionName' ? (value as string) : resolutionName,
      },
    }
    await onSaveQuickUpdate(updated)
  }

  const dateInfo = formatScreenDate(screen.updatedAt || screen.createdAt)
  const isPopup = screen.type === 'POPUP'

  return (
    <div
      className={`flex flex-col h-full overflow-hidden ${
        embedded ? 'bg-transparent' : 'rounded-2xl border border-slate-800/80 bg-[#09101d] shadow-sm'
      }`}
    >
      {/* Top Header */}
      <div className="p-3.5 border-b border-slate-800/80 bg-[#0b1324]/90 backdrop-blur flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-white tracking-tight">Screen Details</h2>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Calendar size={13} className="text-slate-500" />
          <span>
            Updated:{' '}
            <strong className="text-slate-300 font-medium">
              {dateInfo.date} {dateInfo.time}
            </strong>
          </span>
        </div>
      </div>

      {/* Main Body (Scrollable) */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* In Flat View, Preview is placed at the top */}
        {viewMode === 'flat' && (
          <div className="space-y-1.5">
            <ScadaFurnacePreview screenTitle={screen.name} showControls={false} />
          </div>
        )}

        {/* Basic Fields: Screen Name & Screen Type */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Screen Name</label>
            <Input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
              }}
              onBlur={() => void handleFieldChange('name', name)}
              className="h-9 text-xs bg-[#080e1a] border-slate-800 hover:border-slate-700 text-white font-medium"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Type</label>
            <div className="h-9 px-3 rounded-md bg-[#080e1a] border border-slate-800 flex items-center gap-2 text-xs font-medium text-white">
              {isPopup ? (
                <>
                  <Layers size={15} className="text-purple-400" />
                  <span>Popup</span>
                </>
              ) : (
                <>
                  <FileText size={15} className="text-blue-400" />
                  <span>Page</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Startup screen checkbox */}
        <div className="py-1">
          <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer hover:text-white select-none">
            <Checkbox
              checked={isStartup}
              onCheckedChange={(checked) => {
                const val = checked === true
                setIsStartup(val)
                void handleFieldChange('isStartup', val)
              }}
            />
            <Home size={14} className="text-blue-400 shrink-0" />
            <span className="font-medium">Set as startup screen (Trang khởi động mặc định)</span>
          </label>
        </div>

        {/* Resolution and Parent Screen Dropdowns */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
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
              <SelectTrigger className="h-9 text-[11px] bg-[#080e1a] border-slate-800">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[#0c1628] border-slate-700 text-[11px]">
                {RESOLUTION_OPTIONS.map((opt) => (
                  <SelectItem key={opt.label} value={opt.label}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <FolderIcon size={14} className="text-amber-400" />
              <span>Parent Screen</span>
            </label>
            <Select
              value={parentFolder}
              onValueChange={(val) => {
                setParentFolder(val)
                void handleFieldChange('parentFolder', val)
              }}
            >
              <SelectTrigger className="h-9 text-[11px] bg-[#080e1a] border-slate-800">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[#0c1628] border-slate-700 text-[11px]">
                {FOLDER_OPTIONS.map((f) => (
                  <SelectItem key={f} value={f}>
                    {f}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Description Field */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">Description</label>
          <Textarea
            value={description}
            onChange={(e) => {
              setDescription(e.target.value)
            }}
            onBlur={() => void handleFieldChange('description', description)}
            placeholder="Mô tả mục đích và chức năng của màn hình này..."
            rows={2}
            className="text-xs bg-[#080e1a] border-slate-800 hover:border-slate-700 text-slate-200 resize-none leading-relaxed"
          />
        </div>

        {/* In Tree View Mode: Preview is rendered here */}
        {viewMode === 'tree' && (
          <div className="pt-1">
            <ScadaFurnacePreview screenTitle={screen.name} showControls={true} />
          </div>
        )}
      </div>

      {/* Footer Action Buttons */}
      <div className="p-3.5 border-t border-slate-800/80 bg-[#070d18] flex items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            onClick={() => onOpenDesigner(screen)}
            className="h-9 gap-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-sm shadow-blue-500/20"
          >
            <ExternalLink size={14} />
            <span>Open Designer</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => onEditScreen(screen)}
            className="h-9 gap-1.5 text-xs bg-[#0b1324] border-slate-700/80 text-slate-300 hover:text-white hover:bg-slate-800"
          >
            <Pencil size={13} />
            <span>Edit</span>
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => onDeleteScreen(screen)}
          className="h-9 gap-1.5 text-xs bg-rose-950/20 border-rose-900/40 text-rose-400 hover:bg-rose-950/50 hover:text-rose-300 hover:border-rose-800"
        >
          <Trash2 size={13} />
          <span>Delete</span>
        </Button>
      </div>
    </div>
  )
}
