import { useCallback, useEffect, useMemo, useState, type ComponentType, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  BellRing,
  Braces,
  Cable,
  Calculator,
  ChevronRight,
  CircleDot,
  Code2,
  Database,
  FileCode2,
  Gauge,
  HardDrive,
  History,
  House,
  Layers3,
  Pencil,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Settings2,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react'
import { projectsApi } from '@/api/projects.api'
import { screensApi } from '@/api/screens.api'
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
import ScreenModal from '@/features/screens/components/ScreenModal'
import ScreenPreview from '@/features/screens/components/ScreenPreview'
import type { Screen, ScreenPayload } from '@/features/screens/screen.types'
import type { Project } from '@/features/projects/project.types'
import DashboardLayout from '@/layouts/DashboardLayout'
import { cn } from '@/lib/utils'

type ProjectTab = 'screens' | 'communication' | 'data' | 'code' | 'alarms' | 'settings'
type IconType = ComponentType<{ size?: number; className?: string }>
const NAV: { id: ProjectTab; label: string; icon: IconType }[] = [
  { id: 'screens', label: 'Screens', icon: Layers3 },
  { id: 'communication', label: 'Communication', icon: Cable },
  { id: 'data', label: 'Data Manager', icon: Database },
  { id: 'code', label: 'Code', icon: Code2 },
  { id: 'alarms', label: 'Alarm / History', icon: BellRing },
  { id: 'settings', label: 'Project Settings', icon: Settings2 },
]
const COMMUNICATION = [
  { label: 'OPC UA', icon: CircleDot },
  { label: 'Modbus', icon: Gauge },
  { label: 'MQTT', icon: Radio },
  { label: 'Database Connections', icon: HardDrive },
]
const DATA = [
  { label: 'PLC Tags', icon: Tag },
  { label: 'MQTT Tags', icon: Radio },
  { label: 'Database Tags', icon: Database },
  { label: 'Internal Tags', icon: Braces },
  { label: 'Calculated Tags', icon: Calculator },
]

export default function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const navigate = useNavigate()
  const [project, setProject] = useState<Project | null>(null)
  const [screens, setScreens] = useState<Screen[]>([])
  const [tab, setTab] = useState<ProjectTab>('screens')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<Screen | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [deleting, setDeleting] = useState<Screen | null>(null)

  const load = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    setError('')
    try {
      const [nextProject, nextScreens] = await Promise.all([
        projectsApi.get(projectId),
        screensApi.listByProject(projectId),
      ])
      setProject(nextProject)
      setScreens(nextScreens)
      setSelectedId((current) =>
        current && nextScreens.some((item) => item.id === current)
          ? current
          : ((nextScreens.find((item) => item.isStartup) ?? nextScreens[0])?.id ?? null),
      )
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể tải dự án.')
    } finally {
      setLoading(false)
    }
  }, [projectId])
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const filtered = useMemo(() => {
    const value = search.trim().toLowerCase()
    return value
      ? screens.filter(
          (item) => item.name.toLowerCase().includes(value) || item.description?.toLowerCase().includes(value),
        )
      : screens
  }, [screens, search])
  const selected = screens.find((item) => item.id === selectedId) ?? null
  const createScreen = () => {
    setEditing(null)
    setModalOpen(true)
  }
  const editScreen = (screen: Screen) => {
    setEditing(screen)
    setModalOpen(true)
  }
  const saveScreen = async (payload: ScreenPayload, screenId?: string) => {
    if (screenId) {
      const updated = await screensApi.update(screenId, payload)
      setScreens((items) => items.map((item) => (item.id === screenId ? updated : item)))
      toast.success('Đã cập nhật màn hình.')
    } else {
      const created = await screensApi.create(payload)
      setScreens((items) => [...items, created])
      setSelectedId(created.id)
      toast.success('Đã tạo màn hình.')
    }
  }
  const setStartup = async (screen: Screen) => {
    if (screen.isStartup) return
    try {
      const updated = await screensApi.update(screen.id, { isStartup: true })
      setScreens((items) => items.map((item) => ({ ...item, isStartup: item.id === updated.id })))
      toast.success(`“${updated.name}” là màn hình khởi đầu.`)
    } catch (requestError) {
      toast.error(requestError instanceof Error ? requestError.message : 'Không thể cập nhật.')
    }
  }
  const removeScreen = async () => {
    if (!deleting) return
    try {
      await screensApi.remove(deleting.id)
      setScreens((items) => items.filter((item) => item.id !== deleting.id))
      if (selectedId === deleting.id) setSelectedId(null)
      setDeleting(null)
      toast.success('Đã xóa màn hình.')
    } catch (requestError) {
      toast.error(requestError instanceof Error ? requestError.message : 'Không thể xóa.')
    }
  }

  return (
    <DashboardLayout contentClassName="min-h-0 overflow-hidden p-0">
      <div className="flex h-full min-h-0 flex-col bg-slate-50 dark:bg-[#070d18]">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-[#09101d]">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <button
              type="button"
              onClick={() => navigate('/projects')}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Danh sách dự án"
            >
              <House size={16} />
            </button>
            <ChevronRight size={14} className="text-slate-400" />
            <strong className="truncate">{project?.name ?? 'Project'}</strong>
            <span className="hidden text-xs text-slate-400 sm:inline">{project?.code}</span>
          </div>
          {project && (
            <span className="rounded-md border px-2 py-1 font-mono text-[11px] text-slate-500 dark:border-slate-700">
              {project.screenWidth} × {project.screenHeight}
            </span>
          )}
        </div>
        {error && (
          <div
            role="alert"
            className="m-3 flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            <span className="flex-1">{error}</span>
            <Button size="sm" variant="ghost" onClick={() => void load()}>
              <RefreshCw size={13} /> Thử lại
            </Button>
          </div>
        )}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <aside className="w-[210px] shrink-0 overflow-y-auto border-r border-border bg-card p-3">
            <div className="mb-3 px-2">
              <p className="truncate text-sm font-semibold text-foreground">{project?.name ?? 'Project'}</p>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Project explorer</p>
            </div>
            <nav className="space-y-1">
              {NAV.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors outline-none',
                      tab === item.id
                        ? 'bg-primary/15 text-primary font-semibold'
                        : 'text-muted-foreground hover:bg-primary/10 hover:text-primary focus-visible:bg-primary/10 focus-visible:text-primary',
                    )}
                  >
                    <Icon size={15} />
                    <span className="flex-1">{item.label}</span>
                    <ChevronRight size={13} />
                  </button>
                )
              })}
            </nav>
          </aside>
          <aside className="w-[330px] shrink-0 overflow-y-auto border-r bg-white dark:border-slate-800 dark:bg-[#0b1324]">
            <ExplorerPanel
              tab={tab}
              screens={filtered}
              selectedId={selectedId}
              search={search}
              onSearch={setSearch}
              onSelect={setSelectedId}
              onCreate={createScreen}
              onEdit={editScreen}
              onDelete={setDeleting}
              onStartup={setStartup}
            />
          </aside>
          <main className="min-w-0 flex-1 overflow-y-auto p-5 lg:p-7">
            {loading ? (
              <div className="grid h-full place-items-center text-sm text-slate-400">Đang tải dự án…</div>
            ) : tab === 'screens' ? (
              <ScreenWorkspace
                screen={selected}
                project={project}
                onOpen={(screen) => navigate(`/designer/${screen.id}`)}
                onEdit={editScreen}
                onCreate={createScreen}
              />
            ) : tab === 'settings' && project ? (
              <ProjectSettings
                project={project}
                onSaved={(updated) => {
                  setProject(updated)
                  void load()
                }}
              />
            ) : (
              <Placeholder tab={tab} />
            )}
          </main>
        </div>
      </div>
      <ScreenModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        projectId={projectId ?? ''}
        screenToEdit={editing}
        onSave={saveScreen}
        screenWidth={project?.screenWidth ?? 1920}
        screenHeight={project?.screenHeight ?? 1080}
      />
      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa màn hình?</AlertDialogTitle>
            <AlertDialogDescription>
              Màn hình “{deleting?.name}” và toàn bộ widget bên trong sẽ bị xóa vĩnh viễn.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={() => void removeScreen()} className="bg-rose-600 text-white hover:bg-rose-500">
              Xóa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  )
}

function ExplorerPanel({
  tab,
  screens,
  selectedId,
  search,
  onSearch,
  onSelect,
  onCreate,
  onEdit,
  onDelete,
  onStartup,
}: {
  tab: ProjectTab
  screens: Screen[]
  selectedId: string | null
  search: string
  onSearch: (value: string) => void
  onSelect: (id: string) => void
  onCreate: () => void
  onEdit: (screen: Screen) => void
  onDelete: (screen: Screen) => void
  onStartup: (screen: Screen) => void
}) {
  const title = NAV.find((item) => item.id === tab)?.label ?? ''
  if (tab !== 'screens') {
    const items = tab === 'communication' ? COMMUNICATION : tab === 'data' ? DATA : []
    return (
      <div>
        <div className="border-b p-4 dark:border-slate-800">
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="text-[11px] text-slate-400">Cấu trúc chức năng của dự án</p>
        </div>
        {items.length ? (
          <div className="p-2">
            {items.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.label}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300"
                >
                  <Icon size={14} className="text-slate-400" />
                  {item.label}
                </div>
              )
            })}
          </div>
        ) : (
          <p className="p-4 text-xs leading-relaxed text-slate-400">
            Nội dung cấu hình sẽ được bổ sung ở giai đoạn tiếp theo.
          </p>
        )}
      </div>
    )
  }
  return (
    <div>
      <div className="border-b p-3 dark:border-slate-800">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Screens</h2>
            <p className="text-[11px] text-slate-400">{screens.length} màn hình</p>
          </div>
          <Button size="icon" onClick={onCreate} className="h-8 w-8">
            <Plus size={15} />
          </Button>
        </div>
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Tìm kiếm màn hình..."
            className="h-8 pl-8 pr-8 text-xs"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>
      <div className="space-y-1 p-2">
        {screens.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-400">Không tìm thấy màn hình.</p>
        ) : (
          screens.map((screen) => (
            <div
              key={screen.id}
              className={cn(
                'rounded-lg border p-2',
                selectedId === screen.id
                  ? 'border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-500/10'
                  : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50',
              )}
            >
              <button
                type="button"
                onClick={() => onSelect(screen.id)}
                className="flex w-full items-center gap-2 text-left"
              >
                <Layers3 size={14} className="text-slate-400" />
                <span className="min-w-0 flex-1 truncate text-xs font-medium">{screen.name}</span>
                {screen.isStartup && <Star size={13} className="fill-amber-400 text-amber-400" />}
              </button>
              {screen.description && (
                <p className="mt-1 truncate pl-[22px] text-[10px] text-slate-400">{screen.description}</p>
              )}
              <div className="mt-2 flex justify-end gap-1 border-t pt-1.5 dark:border-slate-700">
                <IconButton
                  title={screen.isStartup ? 'Màn hình khởi đầu' : 'Đặt làm màn hình khởi đầu'}
                  onClick={() => void onStartup(screen)}
                  disabled={screen.isStartup}
                >
                  <Star size={13} className={screen.isStartup ? 'fill-amber-400 text-amber-400' : ''} />
                </IconButton>
                <IconButton title="Sửa màn hình" onClick={() => onEdit(screen)}>
                  <Pencil size={13} />
                </IconButton>
                <IconButton title="Xóa màn hình" onClick={() => onDelete(screen)}>
                  <Trash2 size={13} />
                </IconButton>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

function IconButton({
  title,
  onClick,
  disabled,
  children,
}: {
  title: string
  onClick: () => void
  disabled?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className="rounded p-1.5 text-slate-400 hover:bg-white hover:text-blue-600 disabled:cursor-default dark:hover:bg-slate-900"
    >
      {children}
    </button>
  )
}

function ScreenWorkspace({
  screen,
  project,
  onOpen,
  onEdit,
  onCreate,
}: {
  screen: Screen | null
  project: Project | null
  onOpen: (screen: Screen) => void
  onEdit: (screen: Screen) => void
  onCreate: () => void
}) {
  if (!screen)
    return (
      <div className="grid h-full min-h-80 place-items-center rounded-xl border border-dashed border-border bg-card">
        <div className="text-center">
          <Layers3 size={34} className="mx-auto text-muted-foreground" />
          <p className="mt-3 text-sm font-semibold text-foreground">Dự án chưa có màn hình</p>
          <Button size="sm" onClick={onCreate} className="mt-4">
            <Plus size={14} /> Tạo màn hình
          </Button>
        </div>
      </div>
    )
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-foreground">{screen.name}</h1>
            {screen.isStartup && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-700">Startup</span>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{screen.description || 'Chưa có mô tả.'}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => onEdit(screen)}>
            <Pencil size={13} /> Chỉnh sửa
          </Button>
          <Button size="sm" onClick={() => onOpen(screen)}>
            <FileCode2 size={14} /> Mở Designer
          </Button>
        </div>
      </div>
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="mb-3 flex justify-between text-xs text-muted-foreground">
          <span>Xem trước màn hình</span>
          <span>
            {project?.screenWidth} × {project?.screenHeight}
          </span>
        </div>
        <ScreenPreview screen={screen} showControls={false} onOpenDesigner={onOpen} />
      </div>
    </div>
  )
}

function ProjectSettings({ project, onSaved }: { project: Project; onSaved: (project: Project) => void }) {
  const [width, setWidth] = useState(String(project.screenWidth))
  const [height, setHeight] = useState(String(project.screenHeight))
  const [saving, setSaving] = useState(false)
  const save = async (event: FormEvent) => {
    event.preventDefault()
    const screenWidth = Number(width)
    const screenHeight = Number(height)
    if (!Number.isInteger(screenWidth) || !Number.isInteger(screenHeight) || screenWidth < 1 || screenHeight < 1) {
      toast.error('Kích thước phải là số nguyên dương.')
      return
    }
    setSaving(true)
    try {
      const updated = await projectsApi.update(project.id, { screenWidth, screenHeight })
      onSaved(updated)
      toast.success('Đã đồng bộ kích thước cho toàn bộ màn hình.')
    } catch (requestError) {
      toast.error(requestError instanceof Error ? requestError.message : 'Không thể lưu.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-xl font-semibold text-foreground">Project Settings</h1>
      <p className="mt-1 text-xs text-muted-foreground">Kích thước chuẩn áp dụng cho tất cả màn hình trong dự án.</p>
      <form onSubmit={save} className="mt-5 rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold text-foreground">Kích thước màn hình chính</h2>
        <p className="mb-4 text-[11px] text-muted-foreground">Các screen không còn kích thước riêng.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs font-medium text-foreground">
            Chiều rộng (px)
            <Input type="number" min={1} max={16384} value={width} onChange={(event) => setWidth(event.target.value)} />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-foreground">
            Chiều cao (px)
            <Input
              type="number"
              min={1}
              max={16384}
              value={height}
              onChange={(event) => setHeight(event.target.value)}
            />
          </label>
        </div>
        <div className="mt-5 flex justify-end border-t border-border pt-4">
          <Button disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu cài đặt'}</Button>
        </div>
      </form>
    </div>
  )
}

function Placeholder({ tab }: { tab: ProjectTab }) {
  const content = {
    communication: ['Communication', 'Cấu hình OPC UA, Modbus, MQTT và Database Connections.', Cable],
    data: ['Data Manager', 'Quản lý các nhóm biến kết nối của dự án.', Database],
    code: ['Code', 'Quản lý các script HTML và JavaScript nhúng.', Code2],
    alarms: ['Alarm / History', 'Cấu hình cảnh báo và lịch sử dữ liệu.', History],
  } as const
  if (tab === 'screens' || tab === 'settings') return null
  const [title, description, Icon] = content[tab]
  return (
    <div className="grid h-full min-h-80 place-items-center rounded-xl border border-dashed border-border bg-card">
      <div className="text-center">
        <Icon size={36} className="mx-auto text-muted-foreground" />
        <h1 className="mt-4 text-lg font-semibold text-foreground">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
        <span className="mt-4 inline-block rounded-full bg-muted px-3 py-1 text-[10px] uppercase text-muted-foreground">
          Coming soon
        </span>
      </div>
    </div>
  )
}
