import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Layers3, LayoutTemplate, Pencil, Plus, RefreshCw, Search, X } from 'lucide-react'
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

export default function ProjectScreensTab({
  currentScreenId,
  screens,
  onRefresh,
  onOpenCreateModal,
  onOpenEditModal,
}: ProjectScreensTabProps) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const pages = useMemo(() => {
    const query = search.trim().toLowerCase()
    return screens.filter((screen) => screen.type === 'PAGE' && (!query || screen.name.toLowerCase().includes(query)))
  }, [screens, search])

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await onRefresh()
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <div className="flex h-full flex-col bg-white dark:bg-[#080e1a]">
      <div className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/50 px-3 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <div className="flex min-w-0 items-center gap-2">
          <Layers3 size={15} className="shrink-0 text-blue-600 dark:text-blue-400" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white">Màn hình</span>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {pages.length}
          </span>
        </div>
        <Button
          size="icon-xs"
          variant="ghost"
          onClick={() => void handleRefresh()}
          disabled={refreshing}
          title="Làm mới"
          aria-label="Làm mới danh sách màn hình"
        >
          <RefreshCw size={13} className={cn(refreshing && 'animate-spin')} />
        </Button>
      </div>

      <div className="shrink-0 border-b border-slate-200/80 p-2.5 dark:border-slate-800/80">
        <Button
          size="sm"
          variant="outline"
          className="h-9 w-full gap-1.5 rounded-md text-xs"
          onClick={onOpenCreateModal}
        >
          <Plus size={13} /> Tạo màn hình
        </Button>
      </div>

      <div className="shrink-0 border-b border-slate-200/80 p-2.5 dark:border-slate-800/80">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm màn hình..."
            className="h-9 rounded-md border-slate-200/90 bg-white pl-8 pr-8 text-xs dark:border-slate-800 dark:bg-[#0c1629]"
          />
          {search && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setSearch('')}
              aria-label="Xóa tìm kiếm"
              className="absolute right-1.5 top-1/2 -translate-y-1/2"
            >
              <X size={12} />
            </Button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 pb-8">
        <section className="space-y-1.5">
          <div className="flex items-center gap-2 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <LayoutTemplate size={13} />
            <span>Màn hình trang</span>
            <span className="ml-auto font-mono">{pages.length}</span>
          </div>
          {pages.length === 0 ? (
            <p className="rounded-md border border-dashed border-slate-200 px-3 py-4 text-center text-[11px] text-slate-400 dark:border-slate-800">
              Chưa có màn hình
            </p>
          ) : (
            pages.map((screen) => {
              const active = screen.id === currentScreenId
              return (
                <div
                  key={screen.id}
                  className={cn(
                    'group flex items-center gap-1 rounded-md border border-transparent pr-1 transition-colors',
                    active
                      ? 'border-blue-200 bg-blue-50 text-blue-950 dark:border-blue-900 dark:bg-[#102347] dark:text-blue-100'
                      : 'text-slate-700 hover:bg-slate-100/70 dark:text-slate-300 dark:hover:bg-slate-800/60',
                  )}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-9 min-w-0 flex-1 justify-start gap-2 rounded-md px-2 text-xs font-medium"
                    onClick={() => navigate(`/designer/${screen.id}`)}
                    title={screen.name}
                  >
                    <LayoutTemplate
                      size={15}
                      className={cn('shrink-0', active ? 'text-blue-600 dark:text-sky-400' : 'text-slate-400')}
                    />
                    <span className="truncate">{screen.name}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                    onClick={() => onOpenEditModal(screen)}
                    aria-label={`Chỉnh sửa ${screen.name}`}
                    title="Chỉnh sửa"
                  >
                    <Pencil size={12} />
                  </Button>
                </div>
              )
            })
          )}
        </section>
      </div>
    </div>
  )
}
