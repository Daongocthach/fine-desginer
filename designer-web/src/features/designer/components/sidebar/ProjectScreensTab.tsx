import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronRight, Folder, Layers3, Monitor, Plus, RefreshCw, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Screen } from '@/features/screens/screen.types'
import { cn } from '@/lib/utils'

export interface ProjectScreensTabProps {
  projectId: string
  currentScreenId: string
  screens: Screen[]
  onRefresh: () => Promise<void>
  onOpenCreateModal: () => void
  onOpenEditModal: (screen: Screen) => void
}

interface PopupItem {
  id: string
  name: string
  width: number
  height: number
}

// Mock popups for each screen as requested
function getScreenPopups(screenId: string): PopupItem[] {
  return [
    {
      id: `${screenId}-popup-1`,
      name: 'Popup Điều khiển van',
      width: 450,
      height: 300,
    },
    {
      id: `${screenId}-popup-2`,
      name: 'Popup Thông số động cơ',
      width: 600,
      height: 400,
    },
    {
      id: `${screenId}-popup-3`,
      name: 'Popup Xác nhận cảnh báo',
      width: 400,
      height: 250,
    },
  ]
}

export default function ProjectScreensTab({
  currentScreenId,
  screens,
  onRefresh,
  onOpenCreateModal,
}: ProjectScreensTabProps) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [collapsedScreens, setCollapsedScreens] = useState<Record<string, boolean>>({})
  const [selectedPopupId, setSelectedPopupId] = useState<string | null>(null)

  const toggleScreen = (screenId: string) => {
    setCollapsedScreens((prev) => ({
      ...prev,
      [screenId]: !prev[screenId],
    }))
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await onRefresh()
    } finally {
      setRefreshing(false)
    }
  }

  // Filter screens based on search query
  const filteredScreens = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return screens

    return screens.filter((screen) => {
      const matchScreenName = screen.name.toLowerCase().includes(q)
      const popups = getScreenPopups(screen.id)
      const matchPopup = popups.some((p) => p.name.toLowerCase().includes(q))
      return matchScreenName || matchPopup
    })
  }, [screens, search])

  return (
    <div className="flex h-full flex-col bg-white dark:bg-[#080e1a]">
      {/* Header Panel */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200/80 bg-slate-50/50 px-3.5 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <div className="flex items-center gap-2">
          <Layers3 size={15} className="text-blue-600 dark:text-blue-400" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white">Màn hình</span>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {screens.length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className="h-7 w-7 p-0 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            title="Làm mới màn hình"
            aria-label="Làm mới màn hình"
          >
            <RefreshCw size={13} className={cn(refreshing && 'animate-spin')} />
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onOpenCreateModal}
            className="h-7 gap-1 border-slate-200/90 px-2 text-xs text-slate-700 hover:border-blue-500 hover:text-blue-600 dark:border-slate-800 dark:text-slate-300 dark:hover:border-blue-400 dark:hover:text-blue-300"
          >
            <Plus size={13} />
            <span>Thêm mới</span>
          </Button>
        </div>
      </div>

      {/* Search Input */}
      <div className="shrink-0 border-b border-slate-200/80 p-2.5 dark:border-slate-800/80">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm kiếm màn hình, popup..."
            className="h-8 border-slate-200/90 bg-white pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:border-blue-500 focus-visible:ring-1 focus-visible:ring-blue-500 dark:border-slate-800 dark:bg-[#0c1629] dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          {search && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setSearch('')}
              aria-label="Xóa tìm kiếm"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 h-6 w-6 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X size={12} />
            </Button>
          )}
        </div>
      </div>

      {/* Tree Hierarchy Content: Level 1 (Screen) & Level 2 (Popup) */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-8 sm:pb-10 font-sans [padding-bottom:max(2rem,env(safe-area-inset-bottom,0px)+1rem)]">
        {filteredScreens.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">Không tìm thấy màn hình phù hợp với "{search}"</div>
        ) : (
          <div className="space-y-3">
            {filteredScreens.map((screen) => {
              const isActive = screen.id === currentScreenId
              const isCollapsed = collapsedScreens[screen.id] ?? false
              const popups = getScreenPopups(screen.id)

              return (
                <div key={screen.id} className="select-none">
                  {/* Level 1: Icon Screen + Tên Screen (không hiển thị kích thước hay thông tin khác) */}
                  <div
                    className={cn(
                      'group flex w-full items-center gap-2 rounded-lg py-1.5 px-2 text-left transition-colors cursor-pointer',
                      isActive
                        ? 'bg-blue-50/90 text-blue-950 dark:bg-[#102347] dark:text-blue-100 font-semibold shadow-2xs'
                        : 'text-slate-800 hover:bg-slate-100/70 dark:text-slate-200 dark:hover:bg-slate-850/50',
                    )}
                  >
                    {/* Toggle Chevron for Popups */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        toggleScreen(screen.id)
                      }}
                      className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 p-0.5"
                      title={isCollapsed ? 'Mở rộng popups' : 'Thu gọn popups'}
                    >
                      {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                    </button>

                    {/* Level 1 Item Content: Click to Navigate Screen */}
                    <div
                      onClick={() => navigate(`/designer/${screen.id}`)}
                      className="flex items-center gap-2 min-w-0 flex-1"
                    >
                      <Monitor
                        size={16}
                        className={cn('shrink-0', isActive ? 'text-blue-600 dark:text-sky-400' : 'text-[#0284c7]')}
                      />
                      <span className="truncate text-xs tracking-tight">{screen.name}</span>
                    </div>
                  </div>

                  {/* Level 2: Popups with Tree Line, Folder Icon, Name and Dimensions */}
                  {!isCollapsed && (
                    <div className="relative mt-1 ml-3.5 pl-4 space-y-1">
                      {popups.map((popup, popupIndex) => {
                        const isPopupSelected = selectedPopupId === popup.id
                        const isLast = popupIndex === popups.length - 1

                        return (
                          <div
                            key={popup.id}
                            onClick={() => setSelectedPopupId(popup.id)}
                            className={cn(
                              'group relative flex cursor-pointer items-center justify-between gap-2.5 rounded-lg py-1.5 px-2 transition-all',
                              isPopupSelected
                                ? 'bg-blue-50/70 text-blue-950 dark:bg-[#102347]/60 dark:text-blue-100'
                                : 'text-slate-700 hover:bg-slate-100/60 dark:text-slate-300 dark:hover:bg-slate-850/50',
                            )}
                          >
                            {/* Vertical Line Connector (upper half) */}
                            <span
                              className={cn(
                                'pointer-events-none absolute -left-[17px] w-0.5 bg-slate-200/90 dark:bg-slate-800',
                                popupIndex === 0 ? 'top-0 h-1/2' : '-top-1 h-[calc(50%+4px)]',
                              )}
                            />
                            {/* Vertical Line Connector (lower half - ends at dot on last item) */}
                            {!isLast && (
                              <span className="pointer-events-none absolute -left-[17px] top-1/2 h-1/2 w-0.5 bg-slate-200/90 dark:bg-slate-800" />
                            )}

                            {/* Horizontal Branch Connector with Circular Dot */}
                            <span className="pointer-events-none absolute -left-[17px] top-1/2 -translate-y-1/2 flex items-center">
                              <span className="h-px w-2.5 bg-slate-300 dark:bg-slate-700" />
                              <span className="h-2 w-2 rounded-full border border-white shadow-2xs bg-blue-500 ring-1 ring-blue-400/40 dark:border-[#080e1a]" />
                            </span>

                            {/* Folder Icon + Popup Name */}
                            <div className="flex items-center gap-2 min-w-0 flex-1 pl-0.5">
                              <Folder size={14} className="text-black dark:text-white shrink-0" />
                              <span className="truncate text-xs font-medium text-[#0f2b5c] dark:text-sky-200">
                                {popup.name}
                              </span>
                            </div>

                            {/* Popup Dimensions (chỉ popup ở level 2 mới có kích thước) */}
                            <span className="shrink-0 font-mono text-[10px] text-slate-400 dark:text-slate-500">
                              {popup.width} × {popup.height}
                            </span>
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
  )
}
