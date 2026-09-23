import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Layers3, Pencil, Plus, Search, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { toast } from '@/components/ui/sonner'
import type { Screen } from '@/features/screens/screen.types'
import { useScreenMutations } from '@/features/screens/use-screens'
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
  const [pendingStartup, setPendingStartup] = useState<Screen | null>(null)
  const { update } = useScreenMutations()

  const filteredScreens = screens.filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase()))

  const handleSetStartup = async (screen: Screen) => {
    if (screen.isStartup) return
    try {
      await update.mutateAsync({ id: screen.id, payload: { isStartup: true } })
      await onRefresh()
      toast.success(`“${screen.name}” đã được đặt làm màn hình khởi đầu.`)
      setPendingStartup(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không thể cập nhật màn hình khởi đầu.')
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex h-12 items-center justify-between border-b border-slate-200/80 bg-slate-50/50 px-3.5 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <div className="flex items-center gap-2">
          <Layers3 size={15} className="text-blue-600 dark:text-blue-400" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white">Màn hình</span>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {screens.length}
          </span>
        </div>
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

      {/* Search Input */}
      <div className="border-b border-slate-200/80 p-3 dark:border-slate-800/80">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm kiếm màn hình..."
            className="h-8 border-slate-200/90 bg-white pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:border-blue-500 focus-visible:ring-1 focus-visible:ring-blue-500 dark:border-slate-800 dark:bg-[#0c1629] dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Xoá tìm kiếm"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Screens List */}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {filteredScreens.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200/90 p-6 text-center text-xs dark:border-slate-800">
            <p className="text-slate-500 dark:text-slate-400">Không tìm thấy màn hình phù hợp.</p>
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="mt-2 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                Xoá tìm kiếm
              </button>
            )}
          </div>
        ) : (
          filteredScreens.map((screen) => {
            const isActive = screen.id === currentScreenId
            return (
              <div
                key={screen.id}
                className={cn(
                  'group relative rounded-xl border p-2.5 transition-all',
                  isActive
                    ? 'border-blue-500/60 bg-blue-50/50 shadow-xs dark:border-blue-500/50 dark:bg-blue-950/25'
                    : 'border-slate-200/80 bg-slate-50/30 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800/80 dark:bg-[#0c1527]/40 dark:hover:border-slate-700 dark:hover:bg-[#0f1b32]',
                )}
              >
                {/* Main Card Clickable Link */}
                <button
                  type="button"
                  onClick={() => navigate(`/designer/${screen.id}`)}
                  className="flex w-full items-start gap-2.5 text-left"
                >
                  <div
                    className={cn(
                      'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors',
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-200/70 text-slate-600 group-hover:bg-blue-500/10 group-hover:text-blue-600 dark:bg-slate-800 dark:text-slate-400 dark:group-hover:bg-blue-500/15 dark:group-hover:text-blue-400',
                    )}
                  >
                    <Layers3 size={15} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          'truncate font-medium text-xs',
                          isActive
                            ? 'font-semibold text-blue-900 dark:text-blue-200'
                            : 'text-slate-800 dark:text-slate-200',
                        )}
                        title={screen.name}
                      >
                        {screen.name}
                      </span>
                      {screen.isStartup && (
                        <span title="Màn hình khởi đầu">
                          <Star size={12} className="shrink-0 fill-amber-400 text-amber-400" />
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono">
                        {screen.width} × {screen.height}
                      </span>
                      {isActive && (
                        <span className="rounded bg-blue-100 px-1.5 py-0.2 font-medium text-blue-700 dark:bg-blue-900/60 dark:text-blue-300">
                          Đang mở
                        </span>
                      )}
                      {screen.isStartup && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.2 font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          Startup
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                {/* Quick Actions Footer */}
                <div className="mt-2 flex items-center justify-end gap-1 border-t border-slate-200/60 pt-1.5 dark:border-slate-800/60">
                  <button
                    type="button"
                    onClick={() => !screen.isStartup && setPendingStartup(screen)}
                    title={screen.isStartup ? 'Màn hình khởi đầu' : 'Đặt làm màn hình khởi đầu'}
                    aria-label="Đặt làm màn hình khởi đầu"
                    className={cn(
                      'flex h-6 w-6 items-center justify-center rounded transition-colors',
                      screen.isStartup
                        ? 'text-amber-500 hover:text-amber-600'
                        : 'text-slate-400 hover:bg-slate-200/70 hover:text-amber-500 dark:hover:bg-slate-800',
                    )}
                  >
                    <Star size={12} className={screen.isStartup ? 'fill-amber-400 text-amber-400' : ''} />
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenEditModal(screen)}
                    title="Chỉnh sửa thông số màn hình"
                    aria-label="Chỉnh sửa thông số màn hình"
                    className="flex h-6 w-6 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-blue-600 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                  >
                    <Pencil size={12} />
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>
      <AlertDialog open={Boolean(pendingStartup)} onOpenChange={(open) => !open && setPendingStartup(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Đặt làm màn hình khởi đầu?</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn có chắc muốn đặt “{pendingStartup?.name}” làm màn hình khởi đầu? Màn hình này sẽ được mở mặc định khi
              truy cập Project.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={() => pendingStartup && void handleSetStartup(pendingStartup)}>
              Xác nhận
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
