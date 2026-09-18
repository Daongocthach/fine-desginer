import { useState } from 'react'
import {
  ExternalLink,
  Pencil,
  Trash2,
  Calendar,
  User as UserIcon,
  Monitor,
  Folder as FolderIcon,
  Home,
  Menu,
  Lock,
  FileText,
  Layers,
  Crown,
  FileCode,
} from 'lucide-react'
import type { Screen, ScreenStatus } from '../screen.types'
import { RESOLUTION_OPTIONS, FOLDER_OPTIONS, formatScreenDate } from '../screen-defaults'
import ScadaFurnacePreview from './ScadaFurnacePreview'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'

interface ScreenDetailPanelProps {
  screen: Screen | null
  userRole?: string
  viewMode: 'tree' | 'flat'
  onOpenDesigner: (screen: Screen) => void
  onEditScreen: (screen: Screen) => void
  onDeleteScreen: (screen: Screen) => void
  onSaveQuickUpdate?: (updated: Screen) => void
}

export default function ScreenDetailPanel({
  screen,
  userRole = 'Administrator',
  viewMode,
  onOpenDesigner,
  onEditScreen,
  onDeleteScreen,
  onSaveQuickUpdate,
}: ScreenDetailPanelProps) {
  if (!screen) {
    return (
      <div className="flex flex-col items-center justify-center h-full rounded-2xl border border-slate-800/80 bg-[#09101d] p-8 text-slate-400 text-center">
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
      userRole={userRole}
      viewMode={viewMode}
      onOpenDesigner={onOpenDesigner}
      onEditScreen={onEditScreen}
      onDeleteScreen={onDeleteScreen}
      onSaveQuickUpdate={onSaveQuickUpdate}
    />
  )
}

function ScreenDetailForm({
  screen,
  userRole,
  viewMode,
  onOpenDesigner,
  onEditScreen,
  onDeleteScreen,
  onSaveQuickUpdate,
}: {
  screen: Screen
  userRole: string
  viewMode: 'tree' | 'flat'
  onOpenDesigner: (screen: Screen) => void
  onEditScreen: (screen: Screen) => void
  onDeleteScreen: (screen: Screen) => void
  onSaveQuickUpdate?: (updated: Screen) => void
}) {
  const [name, setName] = useState(screen.name)
  const [status, setStatus] = useState<ScreenStatus>(screen.config?.status || 'ACTIVE')
  const [resolutionName, setResolutionName] = useState(
    screen.config?.resolutionName || `${screen.width} x ${screen.height} (Full HD)`,
  )
  const [parentFolder, setParentFolder] = useState(screen.config?.folder || 'Main')
  const [description, setDescription] = useState(screen.description || '')
  const [isStartup, setIsStartup] = useState(screen.isStartup)
  const [showInNavigation, setShowInNavigation] = useState(screen.config?.showInNavigation ?? true)
  const [requireAuth, setRequireAuth] = useState(screen.config?.requireAuth ?? false)

  const handleFieldChange = (key: string, value: string | boolean) => {
    if (!onSaveQuickUpdate) return
    const updated: Screen = {
      ...screen,
      name: key === 'name' ? (value as string) : name,
      description: key === 'description' ? (value as string) : description,
      isStartup: key === 'isStartup' ? (value as boolean) : isStartup,
      config: {
        ...screen.config,
        status: key === 'status' ? (value as ScreenStatus) : status,
        folder: key === 'parentFolder' ? (value as string) : parentFolder,
        resolutionName: key === 'resolutionName' ? (value as string) : resolutionName,
        showInNavigation: key === 'showInNavigation' ? (value as boolean) : showInNavigation,
        requireAuth: key === 'requireAuth' ? (value as boolean) : requireAuth,
      },
    }
    onSaveQuickUpdate(updated)
  }

  const dateInfo = formatScreenDate(screen.updatedAt || screen.createdAt)
  const isPopup = screen.type === 'POPUP'
  const createdBy = screen.config?.createdBy || 'Tran Ninh'
  const customId = screen.config?.customId || (screen.id.length > 8 ? `SCR-${screen.id.slice(0, 4)}` : screen.id)

  return (
    <div className="flex flex-col h-full rounded-2xl border border-slate-800/80 bg-[#09101d] shadow-sm overflow-hidden">
      {/* Top Header */}
      <div className="p-4 border-b border-slate-800/80 bg-[#0b1324] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-white tracking-tight">Screen Details</h2>
        </div>
        <div className="flex items-center gap-2">
          <Badge className="h-6 px-2.5 text-xs bg-amber-500/10 text-amber-400 border-amber-500/30 gap-1.5 font-medium">
            <Crown size={12} className="text-amber-400" />
            <span>Your role: {userRole}</span>
          </Badge>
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

        {/* Basic Fields: Screen Name & Status */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Screen Name</label>
            <Input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                handleFieldChange('name', e.target.value)
              }}
              className="h-9 text-xs bg-[#080e1a] border-slate-800 hover:border-slate-700 text-white font-medium"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Status</label>
            <Select
              value={status}
              onValueChange={(val: ScreenStatus) => {
                setStatus(val)
                handleFieldChange('status', val)
              }}
            >
              <SelectTrigger className="h-9 text-xs bg-[#080e1a] border-slate-800">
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

        {/* Screen Type & Checkboxes (or metadata) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-2 border-y border-slate-800/80">
          {/* Screen Type & Info */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-300 block">Screen Type</span>
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              {isPopup ? (
                <>
                  <Layers size={16} className="text-purple-400" />
                  <span>Popup</span>
                </>
              ) : (
                <>
                  <FileText size={16} className="text-blue-400" />
                  <span>Page</span>
                </>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {isPopup ? 'Popup dialog window displayed over the screen' : 'Main screen displayed in the project'}
            </p>
          </div>

          {/* Right column: Options / Checkboxes (in Tree View) or Metadata (in Flat View) */}
          {viewMode === 'tree' ? (
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer hover:text-white">
                <input
                  type="checkbox"
                  checked={isStartup}
                  onChange={(e) => {
                    setIsStartup(e.target.checked)
                    handleFieldChange('isStartup', e.target.checked)
                  }}
                  className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-blue-500 h-4 w-4"
                />
                <Home size={14} className="text-blue-400 shrink-0" />
                <span>Set as startup screen</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer hover:text-white">
                <input
                  type="checkbox"
                  checked={showInNavigation}
                  onChange={(e) => {
                    setShowInNavigation(e.target.checked)
                    handleFieldChange('showInNavigation', e.target.checked)
                  }}
                  className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-blue-500 h-4 w-4"
                />
                <Menu size={14} className="text-slate-400 shrink-0" />
                <span>Show in navigation menu</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer hover:text-white">
                <input
                  type="checkbox"
                  checked={requireAuth}
                  onChange={(e) => {
                    setRequireAuth(e.target.checked)
                    handleFieldChange('requireAuth', e.target.checked)
                  }}
                  className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-blue-500 h-4 w-4"
                />
                <Lock size={14} className="text-slate-400 shrink-0" />
                <span>Require authentication</span>
              </label>
            </div>
          ) : (
            <div className="space-y-1.5 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <Calendar size={14} className="text-slate-500" />
                <span>Last updated:</span>
                <strong className="text-slate-200">
                  {dateInfo.date} {dateInfo.time}
                </strong>
              </div>
              <div className="flex items-center gap-2">
                <UserIcon size={14} className="text-slate-500" />
                <span>Created by:</span>
                <strong className="text-slate-200">{createdBy}</strong>
              </div>
              <div className="flex items-center gap-2">
                <FileCode size={14} className="text-slate-500" />
                <span>Screen ID:</span>
                <strong className="text-slate-200 font-mono">{customId}</strong>
              </div>
            </div>
          )}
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
                handleFieldChange('resolutionName', val)
              }}
            >
              <SelectTrigger className="h-9 text-xs bg-[#080e1a] border-slate-800">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[#0c1628] border-slate-700 text-xs">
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
                handleFieldChange('parentFolder', val)
              }}
            >
              <SelectTrigger className="h-9 text-xs bg-[#080e1a] border-slate-800">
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

        {/* Description Field */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">Description</label>
          <Textarea
            value={description}
            onChange={(e) => {
              setDescription(e.target.value)
              handleFieldChange('description', e.target.value)
            }}
            placeholder="Mô tả mục đích và chức năng của màn hình này..."
            rows={2}
            className="text-xs bg-[#080e1a] border-slate-800 hover:border-slate-700 text-slate-200 resize-none leading-relaxed"
          />
        </div>

        {/* In Tree View Mode: Last updated and Created by metadata right before Preview */}
        {viewMode === 'tree' && (
          <div className="flex items-center justify-between text-xs text-slate-400 pt-1 pb-1">
            <div className="flex items-center gap-1.5">
              <Calendar size={13} className="text-slate-500" />
              <span>
                Last updated:{' '}
                <span className="text-slate-300 font-medium">
                  {dateInfo.date} {dateInfo.time}
                </span>
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <UserIcon size={13} className="text-slate-500" />
              <span>
                Created by: <span className="text-slate-300 font-medium">{createdBy}</span>
              </span>
            </div>
          </div>
        )}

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
