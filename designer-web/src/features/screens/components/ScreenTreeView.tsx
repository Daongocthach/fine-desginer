import { useState, useMemo } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FileText,
  Home,
  Layers,
  Search,
  Filter,
  Plus,
  MoreHorizontal,
  ExternalLink,
  Pencil,
  Trash2,
  Copy,
  Star,
} from 'lucide-react'
import type { Screen } from '../screen.types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface ScreenTreeViewProps {
  projectName: string
  screens: Screen[]
  selectedScreenId: string | null
  onSelectScreen: (screen: Screen) => void
  onOpenDesigner: (screen: Screen) => void
  onEditScreen: (screen: Screen) => void
  onDeleteScreen: (screen: Screen) => void
  onDuplicateScreen?: (screen: Screen) => void
  onSetStartup?: (screen: Screen) => void
  onCreateNewScreen: () => void
}

export default function ScreenTreeView({
  projectName,
  screens,
  selectedScreenId,
  onSelectScreen,
  onOpenDesigner,
  onEditScreen,
  onDeleteScreen,
  onDuplicateScreen,
  onSetStartup,
  onCreateNewScreen,
}: ScreenTreeViewProps) {
  const [search, setSearch] = useState('')
  const [filterType, setFilterType] = useState<'ALL' | 'PAGE' | 'POPUP'>('ALL')
  const [isRootOpen, setIsRootOpen] = useState(true)
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    Main: true,
    Settings: true,
    Popups: true,
    System: true,
  })

  const toggleFolder = (folder: string) => {
    setExpandedFolders((prev) => ({ ...prev, [folder]: !prev[folder] }))
  }

  // Filtered screens
  const filteredScreens = useMemo(() => {
    return screens.filter((s) => {
      const matchSearch =
        s.name.toLowerCase().includes(search.toLowerCase()) ||
        (s.description && s.description.toLowerCase().includes(search.toLowerCase()))
      const matchType = filterType === 'ALL' || s.type === filterType
      return matchSearch && matchType
    })
  }, [screens, search, filterType])

  // Group by folder
  const groupedScreens = useMemo(() => {
    const map: Record<string, Screen[]> = {
      Main: [],
      Settings: [],
      Popups: [],
      System: [],
    }

    for (const screen of filteredScreens) {
      const folder = screen.config?.folder || 'Main'
      if (!map[folder]) {
        map[folder] = []
      }
      map[folder].push(screen)
    }

    return map
  }, [filteredScreens])

  const folders = ['Main', 'Settings', 'Popups', 'System'].concat(
    Object.keys(groupedScreens).filter((f) => !['Main', 'Settings', 'Popups', 'System'].includes(f)),
  )

  return (
    <div className="flex flex-col h-full rounded-2xl border border-slate-800/80 bg-[#09101d] shadow-sm overflow-hidden">
      {/* Top Header & Search Tools */}
      <div className="p-4 border-b border-slate-800/70 space-y-3 shrink-0 bg-[#0b1324]">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white tracking-tight">Screens</h2>
          <div className="flex items-center gap-1.5">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={`h-8 w-8 ${filterType !== 'ALL' ? 'text-blue-400 bg-blue-600/10' : 'text-slate-400 hover:text-white'}`}
                  title="Filter type"
                  aria-label="Filter type"
                >
                  <Filter size={15} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-36 bg-[#0c1628] border-slate-700 text-xs">
                <DropdownMenuItem onClick={() => setFilterType('ALL')} className="cursor-pointer">
                  Tất cả loại ({screens.length})
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setFilterType('PAGE')} className="cursor-pointer">
                  Chỉ Pages ({screens.filter((s) => s.type === 'PAGE').length})
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setFilterType('POPUP')} className="cursor-pointer">
                  Chỉ Popups ({screens.filter((s) => s.type === 'POPUP').length})
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              variant="ghost"
              size="icon"
              onClick={onCreateNewScreen}
              className="h-8 w-8 text-slate-400 hover:text-white hover:bg-slate-800/60"
              title="Add screen"
              aria-label="Add screen"
            >
              <Plus size={16} />
            </Button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search screens..."
            className="h-8 pl-8 pr-3 text-xs bg-[#080e1a] border-slate-800 hover:border-slate-700 focus-visible:border-blue-500 text-slate-200 placeholder:text-slate-500"
          />
        </div>
      </div>

      {/* Tree Content Area */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1 text-xs">
        {/* Project Root Node */}
        <div>
          <button
            type="button"
            onClick={() => setIsRootOpen(!isRootOpen)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-slate-300 hover:bg-slate-800/40 hover:text-white transition-colors group"
          >
            <div className="flex items-center gap-2 font-semibold">
              {isRootOpen ? (
                <ChevronDown size={14} className="text-slate-500" />
              ) : (
                <ChevronRight size={14} className="text-slate-500" />
              )}
              {isRootOpen ? (
                <FolderOpen size={16} className="text-blue-400" />
              ) : (
                <Folder size={16} className="text-blue-400" />
              )}
              <span className="truncate max-w-[150px]">{projectName}</span>
            </div>
            <span className="px-1.5 py-0.2 rounded-full bg-slate-800/80 text-[10px] text-slate-400 font-mono">
              {filteredScreens.length}
            </span>
          </button>

          {/* Folders and Screens under Root */}
          {isRootOpen && (
            <div className="ml-4 pl-2 border-l border-slate-800/80 space-y-1 mt-1">
              {folders.map((folderName) => {
                const folderScreens = groupedScreens[folderName] || []
                if (search && folderScreens.length === 0) return null
                const isOpen = expandedFolders[folderName] ?? true

                return (
                  <div key={folderName} className="space-y-0.5">
                    {/* Folder Row */}
                    <button
                      type="button"
                      onClick={() => toggleFolder(folderName)}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded-md text-slate-300 hover:bg-slate-800/40 hover:text-white transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        {isOpen ? (
                          <ChevronDown size={12} className="text-slate-500" />
                        ) : (
                          <ChevronRight size={12} className="text-slate-500" />
                        )}
                        <Folder size={14} className="text-amber-400/90" />
                        <span className="font-medium text-slate-200">{folderName}</span>
                      </div>
                      <span className="px-1.5 py-0.2 rounded-full bg-slate-800/60 text-[10px] text-slate-400 font-mono">
                        {folderScreens.length}
                      </span>
                    </button>

                    {/* Screens inside Folder */}
                    {isOpen && (
                      <div className="ml-4 pl-2 border-l border-slate-800/60 space-y-0.5 mt-0.5">
                        {folderScreens.map((screen) => {
                          const isSelected = selectedScreenId === screen.id
                          const isPopup = screen.type === 'POPUP'
                          const isStartup = screen.isStartup

                          return (
                            <div
                              key={screen.id}
                              onClick={() => onSelectScreen(screen)}
                              className={`group flex items-center justify-between px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-[#132c54] text-white border-l-2 border-blue-500 shadow-sm font-medium'
                                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0 pr-1">
                                {/* Screen Icon: Home if Startup, Square/AppWindow if Popup, FileText if Page */}
                                {isStartup ? (
                                  <Home size={14} className="text-blue-400 shrink-0" />
                                ) : isPopup ? (
                                  <Layers size={14} className="text-purple-400 shrink-0" />
                                ) : (
                                  <FileText size={14} className="text-blue-400 shrink-0" />
                                )}
                                <span className="truncate text-xs">{screen.name}</span>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {isStartup && (
                                  <Badge className="h-4 px-1.5 text-[9px] bg-blue-600/30 text-blue-300 border-blue-500/40 font-medium">
                                    Startup
                                  </Badge>
                                )}

                                {/* Context Menu */}
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity text-slate-400 hover:text-white"
                                      aria-label="Actions"
                                    >
                                      <MoreHorizontal size={14} />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent
                                    align="end"
                                    className="w-40 bg-[#0c1628] border-slate-700 text-xs"
                                  >
                                    <DropdownMenuItem
                                      onClick={() => onOpenDesigner(screen)}
                                      className="cursor-pointer flex items-center gap-2"
                                    >
                                      <ExternalLink size={13} /> Mở Designer
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={() => onEditScreen(screen)}
                                      className="cursor-pointer flex items-center gap-2"
                                    >
                                      <Pencil size={13} /> Chỉnh sửa
                                    </DropdownMenuItem>
                                    {onSetStartup && !screen.isStartup && (
                                      <DropdownMenuItem
                                        onClick={() => onSetStartup(screen)}
                                        className="cursor-pointer flex items-center gap-2"
                                      >
                                        <Star size={13} /> Đặt làm Startup
                                      </DropdownMenuItem>
                                    )}
                                    {onDuplicateScreen && (
                                      <DropdownMenuItem
                                        onClick={() => onDuplicateScreen(screen)}
                                        className="cursor-pointer flex items-center gap-2"
                                      >
                                        <Copy size={13} /> Nhân bản
                                      </DropdownMenuItem>
                                    )}
                                    <DropdownMenuSeparator className="bg-slate-700/60" />
                                    <DropdownMenuItem
                                      onClick={() => onDeleteScreen(screen)}
                                      className="cursor-pointer flex items-center gap-2 text-rose-400 focus:text-rose-300 focus:bg-rose-950/40"
                                    >
                                      <Trash2 size={13} /> Xóa màn hình
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Legend */}
      <div className="p-3 border-t border-slate-800/80 bg-[#070d18] flex items-center justify-around text-[11px] text-slate-400 font-medium shrink-0">
        <div className="flex items-center gap-1.5">
          <FileText size={13} className="text-blue-400" />
          <span>Page</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Layers size={13} className="text-purple-400" />
          <span>Popup</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Home size={13} className="text-blue-400" />
          <span>Startup</span>
        </div>
      </div>
    </div>
  )
}
