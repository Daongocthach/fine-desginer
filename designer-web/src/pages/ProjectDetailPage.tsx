import { useState, useEffect, useMemo, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { FolderTree, List, LayoutGrid, X, RefreshCw, Search, Plus } from 'lucide-react'
import type { Screen, ScreenPayload, ViewMode } from '../features/screens/screen.types'
import ScreenTreeView from '../features/screens/components/ScreenTreeView'
import ScreenFlatView from '../features/screens/components/ScreenFlatView'
import ScreenDetailPanel from '../features/screens/components/ScreenDetailPanel'
import ScreenModal from '../features/screens/components/ScreenModal'
import { screensApi } from '../api/screens.api'
import { projectsApi } from '../api/projects.api'
import type { Project } from '../features/projects/project.types'
import DashboardLayout from '../layouts/DashboardLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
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

export default function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const navigate = useNavigate()

  // Mode state: 'tree' | 'flat' | 'grid'
  const [viewMode, setViewMode] = useState<ViewMode>('tree')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<string>('ALL')

  // Project & screen data
  const [project, setProject] = useState<Project | null>(null)
  const [screens, setScreens] = useState<Screen[]>([])
  const [selectedScreenId, setSelectedScreenId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Modals state
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingScreen, setEditingScreen] = useState<Screen | null>(null)
  const [deletingScreen, setDeletingScreen] = useState<Screen | null>(null)
  const [bulkDeletingIds, setBulkDeletingIds] = useState<string[] | null>(null)

  const loadData = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    setError('')
    try {
      const [loadedProject, loadedScreens] = await Promise.all([
        projectsApi.get(projectId),
        screensApi.listByProject(projectId),
      ])
      setProject(loadedProject)
      setScreens(loadedScreens)
      setSelectedScreenId((current) => {
        if (current && loadedScreens.some((screen) => screen.id === current)) return current
        return loadedScreens.find((screen) => screen.isStartup)?.id ?? loadedScreens[0]?.id ?? null
      })
    } catch (err) {
      setProject(null)
      setScreens([])
      setSelectedScreenId(null)
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu dự án.')
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 0)
    return () => window.clearTimeout(timer)
  }, [loadData])

  const selectedScreen = useMemo(() => {
    return screens.find((s) => s.id === selectedScreenId) || screens[0] || null
  }, [screens, selectedScreenId])

  // Handlers
  const handleOpenDesigner = useCallback(
    (screen: Screen) => {
      navigate(`/designer/${screen.id}`)
    },
    [navigate],
  )

  const handleCreateNewScreen = (type: 'PAGE' | 'POPUP' = 'PAGE', defaultFolder?: string) => {
    const targetFolder = defaultFolder || (type === 'POPUP' ? 'Popups' : 'Main')
    const screenType = defaultFolder === 'Popups' ? 'POPUP' : type
    setEditingScreen({
      id: '',
      projectId: projectId || 'prj-001',
      name: '',
      type: screenType,
      width: 1920,
      height: 1080,
      isStartup: false,
      config: { folder: targetFolder, status: 'ACTIVE' },
      createdAt: '',
      updatedAt: '',
    })
    setIsModalOpen(true)
  }

  const handleEditScreen = (screen: Screen) => {
    setEditingScreen(screen)
    setIsModalOpen(true)
  }

  const handleDeleteScreen = (screen: Screen) => {
    setDeletingScreen(screen)
  }

  const handleSetStartup = async (screen: Screen) => {
    try {
      await screensApi.update(screen.id, { isStartup: true })
      setScreens((current) => current.map((item) => ({ ...item, isStartup: item.id === screen.id })))
      toast.success(`Đã đặt "${screen.name}" làm màn hình khởi động.`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể đặt màn hình khởi động.')
    }
  }

  const handleDuplicateScreen = async (screen: Screen) => {
    const dupName = `${screen.name} (Copy)`
    try {
      const saved = await screensApi.create({
        projectId: screen.projectId,
        name: dupName,
        description: screen.description || undefined,
        type: screen.type,
        width: screen.width,
        height: screen.height,
        isStartup: false,
        config: screen.config,
      })
      setScreens((prev) => [...prev, saved])
      setSelectedScreenId(saved.id)
      toast.success(`Đã nhân bản màn hình "${dupName}".`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể nhân bản màn hình.')
    }
  }

  const handleSaveModal = async (payload: ScreenPayload, screenId?: string) => {
    if (screenId) {
      const updated = await screensApi.update(screenId, payload)
      setScreens((prev) =>
        prev.map((s) => (s.id === screenId ? updated : payload.isStartup ? { ...s, isStartup: false } : s)),
      )
      toast.success(`Đã cập nhật màn hình "${payload.name}".`)
    } else {
      const created = await screensApi.create(payload)
      setScreens((prev) => [
        ...prev.map((screen) => (created.isStartup ? { ...screen, isStartup: false } : screen)),
        created,
      ])
      setSelectedScreenId(created.id)
      toast.success(`Đã tạo màn hình "${payload.name}".`)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deletingScreen) return
    const id = deletingScreen.id
    const screenName = deletingScreen.name

    try {
      await screensApi.remove(id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể xóa màn hình.')
      return
    }

    setScreens((prev) => {
      const next = prev.filter((s) => s.id !== id)
      if (selectedScreenId === id && next.length > 0) {
        setSelectedScreenId(next[0].id)
      }
      return next
    })
    setDeletingScreen(null)
    toast.success(`Đã xóa màn hình "${screenName}".`)
  }

  const handleBulkDelete = (screenIds: string[]) => {
    setBulkDeletingIds(screenIds)
  }

  const handleConfirmBulkDelete = async () => {
    if (!bulkDeletingIds || bulkDeletingIds.length === 0) return
    const ids = new Set(bulkDeletingIds)

    try {
      await Promise.all(bulkDeletingIds.map((id) => screensApi.remove(id)))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể xóa các màn hình đã chọn.')
      setBulkDeletingIds(null)
      await loadData()
      return
    }

    setScreens((prev) => {
      const next = prev.filter((s) => !ids.has(s.id))
      if (selectedScreenId && ids.has(selectedScreenId) && next.length > 0) {
        setSelectedScreenId(next[0].id)
      }
      return next
    })
    toast.success(`Đã xóa ${bulkDeletingIds.length} màn hình đã chọn.`)
    setBulkDeletingIds(null)
  }

  const handleSaveQuickUpdate = async (updated: Screen) => {
    try {
      const saved = await screensApi.update(updated.id, {
        name: updated.name,
        description: updated.description || undefined,
        isStartup: updated.isStartup,
        config: updated.config,
      })
      setScreens((prev) =>
        prev.map((screen) =>
          screen.id === saved.id ? saved : saved.isStartup ? { ...screen, isStartup: false } : screen,
        ),
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu thay đổi màn hình.')
    }
  }

  const projectName = project?.name || 'Chi tiết dự án'

  return (
    <DashboardLayout contentClassName="min-h-full lg:h-full flex flex-col min-h-0 overflow-y-auto lg:overflow-hidden p-3.5 sm:p-5">
      <div className="flex-1 flex flex-col space-y-3 min-h-0 lg:h-full lg:overflow-hidden">
        {/* Error notification banner */}
        {error && (
          <div
            role="alert"
            className="flex items-center justify-between rounded-xl border border-rose-800/60 bg-rose-950/40 p-3.5 text-sm text-rose-300 shrink-0"
          >
            <span>{error}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setError('')}
              className="h-6 w-6 text-rose-400 hover:text-white"
            >
              <X size={16} />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadData()}
              className="ml-3 h-7 gap-1.5 border-rose-800 text-rose-200 hover:bg-rose-900/40"
            >
              <RefreshCw size={13} />
              Thử lại
            </Button>
          </div>
        )}

        {/* SEARCH, FILTER & COMPACT VIEW MODE CONTROLS */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
          {/* Left: Search input & Type Filter */}
          <div className="flex items-center gap-2.5 flex-1 max-w-md">
            <div className="relative flex-1">
              <Search
                size={14}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <Input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search screens..."
                className="h-9 pl-9 pr-8 bg-[#0b1324] border-slate-800 hover:border-slate-700 text-xs text-slate-100 placeholder:text-slate-500"
              />
              {search && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setSearch('')}
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6 text-slate-400 hover:text-slate-200"
                >
                  <X size={12} />
                </Button>
              )}
            </div>

            <div className="w-[130px] shrink-0">
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="h-9 text-[11px] bg-[#0b1324] border-slate-800 text-slate-300 hover:text-white">
                  <SelectValue placeholder="All Types" />
                </SelectTrigger>
                <SelectContent className="bg-[#0c1628] border-slate-700 text-[11px]">
                  <SelectItem value="ALL">Tất cả loại</SelectItem>
                  <SelectItem value="PAGE">Chỉ Pages</SelectItem>
                  <SelectItem value="POPUP">Chỉ Popups</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Right: Compact View Mode Switcher (Tree, Table, Grid) + Add Screen Button */}
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <div className="flex items-center bg-[#0b1324] border border-slate-800 rounded-xl p-1 shrink-0">
              <Button
                type="button"
                variant={viewMode === 'tree' ? 'default' : 'ghost'}
                size="icon"
                onClick={() => setViewMode('tree')}
                aria-label="Tree View"
                title="Tree View (Dạng cây phân cấp)"
                className="h-7 w-7 text-xs"
              >
                <FolderTree size={15} />
              </Button>
              <Button
                type="button"
                variant={viewMode === 'flat' ? 'default' : 'ghost'}
                size="icon"
                onClick={() => setViewMode('flat')}
                aria-label="Table View"
                title="Flat / Table View (Dạng danh sách bảng)"
                className="h-7 w-7 text-xs"
              >
                <List size={15} />
              </Button>
              <Button
                type="button"
                variant={viewMode === 'grid' ? 'default' : 'ghost'}
                size="icon"
                onClick={() => setViewMode('grid')}
                aria-label="Grid View"
                title="Grid View (Sắp xếp dạng khối vuông)"
                className="h-7 w-7 text-xs"
              >
                <LayoutGrid size={15} />
              </Button>
            </div>

            <Button
              type="button"
              onClick={() => handleCreateNewScreen(typeFilter === 'POPUP' ? 'POPUP' : 'PAGE')}
              className="h-9 gap-1.5 px-3 text-xs bg-blue-600 hover:bg-blue-500 text-white font-medium shadow-sm shrink-0"
              title="Thêm màn hình mới"
            >
              <Plus size={15} />
              <span>Thêm màn hình</span>
            </Button>
          </div>
        </div>

        {/* 1 CARD BỌC FULL CONTENT CỐ ĐỊNH LAYOUT GIỐNG BẢNG QUẢN LÝ PROJECTS */}
        {loading ? (
          <div className="flex-1 min-h-[400px] rounded-2xl border border-slate-800/80 bg-[#0b1324] flex flex-col items-center justify-center text-slate-400">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-3" />
            <p className="text-sm font-medium">Đang tải danh sách màn hình...</p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-800/80 bg-[#0b1324] shadow-sm lg:overflow-hidden">
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80 lg:overflow-hidden">
              {/* LEFT PANE: TREE, TABLE HOẶC GRID */}
              <div
                className={`min-h-0 flex flex-col ${
                  viewMode === 'tree'
                    ? 'w-full shrink-0 h-[380px] sm:h-[420px] lg:w-[380px] lg:h-full lg:overflow-hidden'
                    : 'w-full shrink-0 h-[440px] sm:h-[480px] lg:flex-1 lg:shrink lg:h-full lg:overflow-hidden'
                }`}
              >
                {viewMode === 'tree' ? (
                  <ScreenTreeView
                    projectName={projectName}
                    screens={screens}
                    selectedScreenId={selectedScreenId}
                    onSelectScreen={(s) => setSelectedScreenId(s.id)}
                    onOpenDesigner={handleOpenDesigner}
                    onEditScreen={handleEditScreen}
                    onDeleteScreen={handleDeleteScreen}
                    onDuplicateScreen={handleDuplicateScreen}
                    onSetStartup={handleSetStartup}
                    onCreateNewScreen={(folder) =>
                      handleCreateNewScreen(folder === 'Popups' ? 'POPUP' : 'PAGE', folder)
                    }
                    embedded
                    searchTerm={search}
                    filterType={typeFilter as 'ALL' | 'PAGE' | 'POPUP'}
                  />
                ) : (
                  <ScreenFlatView
                    screens={screens}
                    selectedScreenId={selectedScreenId}
                    onSelectScreen={(s) => setSelectedScreenId(s.id)}
                    onOpenDesigner={handleOpenDesigner}
                    onEditScreen={handleEditScreen}
                    onDeleteScreen={handleDeleteScreen}
                    onBulkDelete={handleBulkDelete}
                    onDuplicateScreen={handleDuplicateScreen}
                    onCreateNewScreen={() => handleCreateNewScreen(typeFilter === 'POPUP' ? 'POPUP' : 'PAGE')}
                    embedded
                    viewMode={viewMode === 'grid' ? 'grid' : 'table'}
                    searchTerm={search}
                    filterType={typeFilter}
                    hideHeaderControls
                  />
                )}
              </div>

              {/* RIGHT PANE: SCREEN DETAILS & PREVIEW */}
              <div
                className={`min-h-0 flex flex-col ${
                  viewMode === 'tree'
                    ? 'w-full shrink-0 h-[580px] sm:h-[640px] lg:flex-1 lg:shrink lg:h-full lg:overflow-hidden'
                    : 'w-full shrink-0 h-[580px] sm:h-[640px] lg:w-[460px] xl:w-[500px] lg:h-full lg:overflow-hidden'
                }`}
              >
                <ScreenDetailPanel
                  screen={selectedScreen}
                  viewMode={viewMode}
                  onOpenDesigner={handleOpenDesigner}
                  onEditScreen={handleEditScreen}
                  onDeleteScreen={handleDeleteScreen}
                  onSaveQuickUpdate={handleSaveQuickUpdate}
                  embedded
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Screen Create/Edit Modal */}
      <ScreenModal
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        projectId={projectId || 'prj-001'}
        screenToEdit={editingScreen?.id ? editingScreen : null}
        onSave={handleSaveModal}
      />

      {/* Delete Single Screen Confirmation Alert */}
      <AlertDialog open={!!deletingScreen} onOpenChange={(open) => !open && setDeletingScreen(null)}>
        <AlertDialogContent className="bg-[#09101d] border-slate-700 text-white">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold text-rose-400">Xác nhận xóa màn hình?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-300">
              Bạn có chắc chắn muốn xóa màn hình{' '}
              <strong className="text-white font-semibold">"{deletingScreen?.name}"</strong>? Toàn bộ widgets và cấu
              hình liên kết sẽ bị xóa và không thể hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8 text-xs bg-transparent border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800">
              Hủy
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="h-8 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white"
            >
              Xóa màn hình
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Screens Confirmation Alert */}
      <AlertDialog
        open={!!bulkDeletingIds && bulkDeletingIds.length > 0}
        onOpenChange={(open) => !open && setBulkDeletingIds(null)}
      >
        <AlertDialogContent className="bg-[#09101d] border-slate-700 text-white">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold text-rose-400">
              Xác nhận xóa {bulkDeletingIds?.length} màn hình đã chọn?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-300">
              Hành động này sẽ xóa vĩnh viễn {bulkDeletingIds?.length} màn hình đã chọn cùng toàn bộ widgets liên quan.
              Thao tác này không thể hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8 text-xs bg-transparent border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800">
              Hủy
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmBulkDelete}
              className="h-8 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white"
            >
              Xóa các màn hình đã chọn
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  )
}
