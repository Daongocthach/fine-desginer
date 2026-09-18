import { useState, useEffect, useMemo, useCallback } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  FolderTree,
  ListTree,
  Plus,
  Info,
  ChevronDown,
  FileText,
  Layers,
  ArrowLeft,
  MonitorPlay,
  Network,
  Users,
  X,
} from 'lucide-react'
import type { Screen, ScreenPayload, ScreenStatus, ViewMode } from '../features/screens/screen.types'
import { getDemoScreens } from '../features/screens/screen-defaults'
import ScreenTreeView from '../features/screens/components/ScreenTreeView'
import ScreenFlatView from '../features/screens/components/ScreenFlatView'
import ScreenDetailPanel from '../features/screens/components/ScreenDetailPanel'
import ScreenModal from '../features/screens/components/ScreenModal'
import ProjectThumbnail from '../features/projects/ProjectThumbnail'
import { screensApi } from '../api/screens.api'
import { projectsApi } from '../api/projects.api'
import type { Project } from '../features/projects/project.types'
import { useAuth } from '../features/auth/use-auth'
import DashboardLayout from '../layouts/DashboardLayout'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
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
  const { user } = useAuth()

  // Mode state: 'tree' or 'flat'
  const [viewMode, setViewMode] = useState<ViewMode>('tree')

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

  // Load project and screens
  useEffect(() => {
    if (!projectId) return

    let isMounted = true

    Promise.allSettled([projectsApi.get(projectId), screensApi.listByProject(projectId)])
      .then(([projRes, screensRes]) => {
        if (!isMounted) return

        if (projRes.status === 'fulfilled') {
          setProject(projRes.value)
        } else {
          setProject({
            id: projectId,
            name: 'Furnace W1',
            ownerId: 'u-1',
            status: 'ACTIVE',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          } as Project)
        }

        const sList: Screen[] =
          screensRes.status === 'fulfilled' && screensRes.value.length > 0
            ? screensRes.value
            : getDemoScreens(projectId)

        setScreens(sList)

        // Select the startup screen or second screen (002 - Process) default
        const defaultSelected =
          sList.find((s) => s.name.includes('002 - Process')) || sList.find((s) => s.isStartup) || sList[0] || null

        if (defaultSelected) {
          setSelectedScreenId(defaultSelected.id)
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu dự án.')
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [projectId])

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

  const handleCreateNewScreen = (type: 'PAGE' | 'POPUP' = 'PAGE') => {
    setEditingScreen({
      id: '',
      projectId: projectId || 'prj-001',
      name: '',
      type,
      width: 1920,
      height: 1080,
      isStartup: false,
      config: { folder: type === 'POPUP' ? 'Popups' : 'Main', status: 'ACTIVE' },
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
      const updatedScreens = screens.map((s) => ({
        ...s,
        isStartup: s.id === screen.id,
      }))
      setScreens(updatedScreens)

      await screensApi.update(screen.id, { isStartup: true })
      toast.success(`Đã đặt "${screen.name}" làm màn hình khởi động.`)
    } catch {
      toast.info(`Đã đặt "${screen.name}" làm màn hình khởi động.`)
    }
  }

  const handleDuplicateScreen = async (screen: Screen) => {
    const dupName = `${screen.name} (Copy)`
    const newId = `scr-${Date.now()}`
    const newScreen: Screen = {
      ...screen,
      id: newId,
      name: dupName,
      isStartup: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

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
    } catch {
      // Local fallback
      setScreens((prev) => [...prev, newScreen])
      setSelectedScreenId(newId)
      toast.success(`Đã nhân bản màn hình "${dupName}".`)
    }
  }

  const handleSaveModal = async (payload: ScreenPayload, screenId?: string) => {
    if (screenId) {
      // Update
      try {
        const updated = await screensApi.update(screenId, payload)
        setScreens((prev) => prev.map((s) => (s.id === screenId ? { ...s, ...updated, ...payload } : s)))
      } catch {
        setScreens((prev) =>
          prev.map((s) =>
            s.id === screenId
              ? {
                  ...s,
                  ...payload,
                  updatedAt: new Date().toISOString(),
                }
              : s,
          ),
        )
      }
      toast.success(`Đã cập nhật màn hình "${payload.name}".`)
    } else {
      // Create
      try {
        const created = await screensApi.create(payload)
        setScreens((prev) => [...prev, created])
        setSelectedScreenId(created.id)
      } catch {
        const localId = `scr-${Date.now()}`
        const localScreen: Screen = {
          id: localId,
          projectId: payload.projectId,
          name: payload.name,
          description: payload.description,
          type: payload.type || 'PAGE',
          width: payload.width || 1920,
          height: payload.height || 1080,
          isStartup: payload.isStartup || false,
          config: payload.config,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }
        setScreens((prev) => [...prev, localScreen])
        setSelectedScreenId(localId)
      }
      toast.success(`Đã tạo màn hình "${payload.name}".`)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deletingScreen) return
    const id = deletingScreen.id
    const screenName = deletingScreen.name

    try {
      await screensApi.remove(id)
    } catch {
      // ignore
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

    for (const id of bulkDeletingIds) {
      try {
        await screensApi.remove(id)
      } catch {
        // ignore
      }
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

  const handleBulkStatusChange = async (screenIds: string[], status: ScreenStatus) => {
    const ids = new Set(screenIds)
    setScreens((prev) => prev.map((s) => (ids.has(s.id) ? { ...s, config: { ...s.config, status } } : s)))
    toast.success(`Đã cập nhật trạng thái ${status} cho ${screenIds.length} màn hình.`)
  }

  const handleSaveQuickUpdate = async (updated: Screen) => {
    setScreens((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))
    try {
      await screensApi.update(updated.id, {
        name: updated.name,
        description: updated.description || undefined,
        isStartup: updated.isStartup,
        config: updated.config,
      })
    } catch {
      // ignore
    }
  }

  const projectName = project?.name || 'Chi tiết dự án'
  const ownerName = project?.owner?.displayName || project?.owner?.email || project?.ownerId || 'Không xác định'

  // Header Actions
  const headerActions = (
    <div className="flex items-center gap-2.5">
      <Link to="/projects">
        <Button
          variant="outline"
          size="sm"
          className="gap-2 bg-transparent border-slate-700 hover:bg-slate-800 text-slate-300 hover:text-white"
        >
          <ArrowLeft size={16} />
          <span>Danh sách dự án</span>
        </Button>
      </Link>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" className="gap-2 font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-sm">
            <Plus size={16} className="stroke-[2.5]" />
            <span>New Screen</span>
            <ChevronDown size={14} className="opacity-70" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48 bg-[#0c1628] border-slate-700 text-xs">
          <DropdownMenuItem
            onClick={() => handleCreateNewScreen('PAGE')}
            className="cursor-pointer flex items-center gap-2.5 py-2"
          >
            <FileText size={15} className="text-blue-400" />
            <div>
              <div className="font-semibold text-white">New Page</div>
              <div className="text-[10px] text-slate-400">Main visual HMI screen</div>
            </div>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => handleCreateNewScreen('POPUP')}
            className="cursor-pointer flex items-center gap-2.5 py-2"
          >
            <Layers size={15} className="text-purple-400" />
            <div>
              <div className="font-semibold text-white">New Popup</div>
              <div className="text-[10px] text-slate-400">Modal dialog / detail overlay</div>
            </div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )

  return (
    <DashboardLayout
      title={projectName}
      subtitle={project?.description || 'Quản lý và cấu hình toàn bộ màn hình HMI của dự án.'}
      breadcrumb={`Projects > ${projectName}`}
      action={headerActions}
      contentClassName="h-full flex flex-col min-h-0"
    >
      <div className="flex-1 flex flex-col space-y-4 min-h-0">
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
          </div>
        )}

        {/* 1. PROJECT SUMMARY STRIP */}
        {project && (
          <div className="rounded-2xl border border-slate-800/80 bg-[#0b1324] p-3.5 sm:p-4 shrink-0 flex flex-col md:flex-row md:items-center justify-between gap-3.5">
            <div className="flex items-center gap-3.5 min-w-0">
              <ProjectThumbnail
                src={project.thumbnailUrl}
                alt={project.name}
                presetName={project.name}
                className="w-11 h-11 rounded-xl shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">{project.name}</h2>
                  {project.code && (
                    <span className="text-[11px] px-2 py-0.5 rounded-md bg-slate-800/90 border border-slate-700/80 text-slate-300 font-mono">
                      {project.code}
                    </span>
                  )}
                  <StatusBadge status={project.status} />
                </div>
                <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
                  Chủ dự án: <span className="text-slate-200 font-medium">{ownerName}</span>
                  {project.description && (
                    <>
                      <span className="mx-2 text-slate-600">•</span>
                      <span>{project.description}</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            {/* Quick Stats counters */}
            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 flex-wrap">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#09101d] border border-slate-800 text-xs">
                <MonitorPlay size={14} className="text-blue-400" />
                <span className="text-slate-400">Màn hình:</span>
                <strong className="text-white font-semibold">{screens.length}</strong>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#09101d] border border-slate-800 text-xs">
                <Network size={14} className="text-emerald-400" />
                <span className="text-slate-400">Gateway:</span>
                <strong className="text-white font-semibold">{project._count?.gateways ?? 0}</strong>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#09101d] border border-slate-800 text-xs">
                <Users size={14} className="text-purple-400" />
                <span className="text-slate-400">Thành viên:</span>
                <strong className="text-white font-semibold">{project._count?.members ?? 0}</strong>
              </div>
            </div>
          </div>
        )}

        {/* 2. VIEW MODE SWITCHER CARDS & INFO CALLOUT */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 shrink-0">
          {/* Card 1: Tree View */}
          <div
            onClick={() => setViewMode('tree')}
            className={`md:col-span-3 rounded-2xl p-3.5 sm:p-4 cursor-pointer transition-all border flex items-center gap-3.5 ${
              viewMode === 'tree'
                ? 'bg-[#0e1b33] border-blue-600/70 shadow-sm shadow-blue-500/10 ring-1 ring-blue-500/40'
                : 'bg-[#0b1324] border-slate-800 hover:border-slate-700'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                viewMode === 'tree'
                  ? 'bg-blue-600/25 text-blue-400 border border-blue-500/40'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              <FolderTree size={20} />
            </div>
            <div className="min-w-0">
              <h3
                className={`text-sm font-bold tracking-tight ${viewMode === 'tree' ? 'text-white' : 'text-slate-300'}`}
              >
                Tree View
              </h3>
              <p className="text-xs text-slate-400 mt-0.5 truncate">Hierarchical structure</p>
            </div>
          </div>

          {/* Card 2: Flat View */}
          <div
            onClick={() => setViewMode('flat')}
            className={`md:col-span-3 rounded-2xl p-3.5 sm:p-4 cursor-pointer transition-all border flex items-center gap-3.5 ${
              viewMode === 'flat'
                ? 'bg-[#0e1b33] border-blue-600/70 shadow-sm shadow-blue-500/10 ring-1 ring-blue-500/40'
                : 'bg-[#0b1324] border-slate-800 hover:border-slate-700'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                viewMode === 'flat'
                  ? 'bg-blue-600/25 text-blue-400 border border-blue-500/40'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              <ListTree size={20} />
            </div>
            <div className="min-w-0">
              <h3
                className={`text-sm font-bold tracking-tight ${viewMode === 'flat' ? 'text-white' : 'text-slate-300'}`}
              >
                Flat View
              </h3>
              <p className="text-xs text-slate-400 mt-0.5 truncate">All screens in one level</p>
            </div>
          </div>

          {/* Right Info Banner */}
          <div className="md:col-span-6 rounded-2xl p-3.5 sm:p-4 bg-[#0b1324] border border-slate-800/80 flex items-center gap-3.5 text-xs text-slate-300">
            <div className="w-8 h-8 rounded-lg bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
              <Info size={16} />
            </div>
            <div className="leading-relaxed">
              {viewMode === 'flat' ? (
                <>
                  <strong className="text-slate-200">Flat view hiển thị toàn bộ màn hình cùng một cấp.</strong>{' '}
                  <span className="text-slate-400">Dùng chế độ này để quản lý nhanh và thao tác hàng loạt.</span>
                </>
              ) : (
                <>
                  <strong className="text-slate-200">
                    Tree view sắp xếp màn hình theo danh mục thư mục chức năng.
                  </strong>{' '}
                  <span className="text-slate-400">
                    Bấm vào màn hình bất kỳ để xem trực tiếp chi tiết cấu hình và telemetry.
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* 3. MAIN WORKSPACE: SPLIT SCREEN (LEFT TREE/TABLE + RIGHT DETAILS) */}
        {loading ? (
          <div className="flex-1 min-h-[400px] rounded-2xl border border-slate-800/80 bg-[#09101d] flex flex-col items-center justify-center text-slate-400">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-3" />
            <p className="text-sm font-medium">Đang tải danh sách màn hình...</p>
          </div>
        ) : (
          <div className="flex-1 min-h-[500px] grid grid-cols-1 lg:grid-cols-12 gap-4 pb-4 overflow-hidden">
            {/* LEFT PANEL: TREE VIEW OR FLAT TABLE */}
            <div className={`h-full min-h-0 ${viewMode === 'tree' ? 'lg:col-span-5' : 'lg:col-span-7'}`}>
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
                  onCreateNewScreen={() => handleCreateNewScreen('PAGE')}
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
                  onBulkStatusChange={handleBulkStatusChange}
                  onDuplicateScreen={handleDuplicateScreen}
                />
              )}
            </div>

            {/* RIGHT PANEL: SCREEN DETAILS */}
            <div className={`h-full min-h-0 ${viewMode === 'tree' ? 'lg:col-span-7' : 'lg:col-span-5'}`}>
              <ScreenDetailPanel
                screen={selectedScreen}
                userRole={user?.role === 'ADMIN' ? 'Administrator' : user?.role || 'Administrator'}
                viewMode={viewMode}
                onOpenDesigner={handleOpenDesigner}
                onEditScreen={handleEditScreen}
                onDeleteScreen={handleDeleteScreen}
                onSaveQuickUpdate={handleSaveQuickUpdate}
              />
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

/**
 * Renders status pill badge matching shadcn UI
 */
function StatusBadge({ status }: { status?: string }) {
  const st = (status || '').toUpperCase()

  if (st === 'ACTIVE') {
    return (
      <Badge variant="active">
        <span className="w-1.5 h-1.5 rounded-full bg-[#10b981]" />
        <span>Active</span>
      </Badge>
    )
  }

  if (st === 'WARNING') {
    return (
      <Badge variant="warning">
        <span className="w-1.5 h-1.5 rounded-full bg-[#f59e0b]" />
        <span>Warning</span>
      </Badge>
    )
  }

  if (st === 'OFFLINE') {
    return (
      <Badge variant="offline">
        <span className="w-1.5 h-1.5 rounded-full bg-[#f43f5e]" />
        <span>Offline</span>
      </Badge>
    )
  }

  return (
    <Badge variant="archived">
      <span className="w-1.5 h-1.5 rounded-full bg-[#94a3b8]" />
      <span>Archived</span>
    </Badge>
  )
}
