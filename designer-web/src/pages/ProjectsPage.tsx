import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Plus,
  Search,
  Folder,
  List,
  LayoutGrid,
  ArrowUpDown,
  MoreHorizontal,
  Pencil,
  Trash2,
  X,
  Layers,
  Tag,
  UserCog,
  ImagePlus,
  RefreshCw,
  Play,
  Square,
  AlertTriangle,
  Eye,
  ExternalLink,
  Upload,
} from 'lucide-react'
import { resolveApiAssetUrl } from '../api/http-client'
import { useAuth } from '../features/auth/use-auth'
import { useTranslation } from 'react-i18next'
import ProjectThumbnail from '../features/projects/ProjectThumbnail'
import ProjectMembersModal from '../features/projects/ProjectMembersModal'
import ProjectMembersAvatarGroup from '../features/projects/ProjectMembersAvatarGroup'
import { INDUSTRIAL_PRESETS, formatProjectDate } from '../features/projects/project-defaults'
import type { Project, ProjectPayload, ProjectStatusType } from '../features/projects/project.types'
import { useProjectMutations, useProjects } from '../features/projects/use-projects'
import DashboardLayout from '../layouts/DashboardLayout'

// shadcn UI Primitives
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from '@/components/ui/table'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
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

type ViewMode = 'table' | 'grid'
type SortField = 'updatedAt' | 'name' | 'screens' | 'tags'
type SortOrder = 'asc' | 'desc'

function projectEntryPath(project: Project) {
  if (project.defaultScreenId) {
    return `/designer/${project.defaultScreenId}`
  }
  return `/projects/${project.id}`
}

function ProjectDesignerLink({
  project,
  enabled,
  className,
  title,
  children,
}: {
  project: Project
  enabled: boolean
  className?: string
  title?: string
  children: ReactNode
}) {
  if (!enabled) return <span className={className}>{children}</span>
  return (
    <Link to={projectEntryPath(project)} className={className} title={title}>
      {children}
    </Link>
  )
}

function OperatorRuntimeLink({ project }: { project: Project }) {
  const label = project.publishedAt ? `Mở bản xuất bản ${project.name}` : `${project.name} chưa được xuất bản`
  if (!project.publishedAt) {
    return (
      <Button type="button" variant="ghost" size="icon" disabled aria-label={label} title={label}>
        <ExternalLink size={15} />
      </Button>
    )
  }
  return (
    <Button asChild type="button" variant="ghost" size="icon" title={label}>
      <Link to={`/runtime/${project.id}`} target="_blank" rel="noreferrer" aria-label={label}>
        <ExternalLink size={15} />
      </Link>
    </Button>
  )
}

interface FormState {
  name: string
  code: string
  description: string
  status: ProjectStatusType
  thumbnailUrl: string
}

const defaultForm: FormState = {
  name: '',
  code: '',
  description: '',
  status: 'STOPPED',
  thumbnailUrl: INDUSTRIAL_PRESETS[0].thumb,
}

const MAX_IMAGE_SIZE = 5 * 1024 * 1024
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const emptyProjects: Project[] = []

export default function ProjectsPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const navigate = useNavigate()
  const projectsQuery = useProjects()
  const { create, update, publish, unpublish, uploadThumbnail, remove } = useProjectMutations()
  const projects = projectsQuery.data ?? emptyProjects
  const loading = projectsQuery.isLoading
  const refreshing = projectsQuery.isFetching && !projectsQuery.isLoading
  const projectsError =
    projectsQuery.error instanceof Error
      ? projectsQuery.error.message
      : projectsQuery.error
        ? 'Không thể tải danh sách dự án.'
        : ''
  const [error, setError] = useState('')
  const saving = create.isPending || update.isPending || uploadThumbnail.isPending

  // Filters, search & view mode
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [sortField, setSortField] = useState<SortField>('updatedAt')
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc')
  const [viewMode, setViewMode] = useState<ViewMode>('table')

  // Pagination - Mặc định 20 dòng theo yêu cầu
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  // Modal create/edit
  const [showModal, setShowModal] = useState(false)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [membersProject, setMembersProject] = useState<Project | null>(null)
  const [form, setForm] = useState<FormState>(defaultForm)
  const [pendingImage, setPendingImage] = useState<File | null>(null)
  const [imagePreviewUrl, setImagePreviewUrl] = useState('')
  const [isDraggingImage, setIsDraggingImage] = useState(false)
  const imageInputRef = useRef<HTMLInputElement>(null)

  // Confirm delete state
  const [deletingProject, setDeletingProject] = useState<Project | null>(null)
  const isDeleting = remove.isPending

  // Confirm start/stop state
  const [statusTargetProject, setStatusTargetProject] = useState<Project | null>(null)
  const isUpdatingStatus = update.isPending
  const [publicationTargetProject, setPublicationTargetProject] = useState<Project | null>(null)
  const isUpdatingPublication = publish.isPending || unpublish.isPending

  const canCreate = user?.role === 'ADMIN' || Boolean(user?.permissions?.includes('projects.create'))
  const canOpenDesigner = user?.role === 'ADMIN' || Boolean(user?.permissions?.includes('designer.access'))

  const loadProjects = useCallback(
    async (refresh = false) => {
      setError('')
      try {
        const result = await projectsQuery.refetch()
        if (result.error) throw result.error
        if (refresh) toast.success('Đã làm mới danh sách dự án.')
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : 'Không thể tải danh sách dự án.')
      }
    },
    [projectsQuery],
  )

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl)
    }
  }, [imagePreviewUrl])

  // Filter and sort projects
  const filteredProjects = useMemo(() => {
    let result = [...projects]

    // Status filter
    if (statusFilter !== 'ALL') {
      result = result.filter((p) => (p.status || '').toUpperCase() === statusFilter)
    }

    // Search query
    const q = search.trim().toLowerCase()
    if (q) {
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.code && p.code.toLowerCase().includes(q)) ||
          (p.description && p.description.toLowerCase().includes(q)) ||
          (p.owner?.displayName && p.owner.displayName.toLowerCase().includes(q)),
      )
    }

    // Sort
    result.sort((a, b) => {
      let comparison: number
      if (sortField === 'name') {
        comparison = a.name.localeCompare(b.name)
      } else if (sortField === 'screens') {
        const aScreens = a._count?.screens ?? 0
        const bScreens = b._count?.screens ?? 0
        comparison = aScreens - bScreens
      } else if (sortField === 'tags') {
        const aTags = a.tagsCount
        const bTags = b.tagsCount
        comparison = aTags - bTags
      } else {
        // updatedAt
        const aTime = new Date(a.updatedAt || a.createdAt).getTime()
        const bTime = new Date(b.updatedAt || b.createdAt).getTime()
        comparison = aTime - bTime
      }
      return sortOrder === 'asc' ? comparison : -comparison
    })

    return result
  }, [projects, statusFilter, search, sortField, sortOrder])

  // Paginated list
  const totalPages = Math.max(1, Math.ceil(filteredProjects.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paginatedProjects = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredProjects.slice(start, start + pageSize)
  }, [filteredProjects, safePage, pageSize])

  function handleRowClick(e: React.MouseEvent, project: Project) {
    if (!canOpenDesigner || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) {
      return
    }
    const target = e.target as HTMLElement | null
    if (target?.closest('button, a, input, [role="button"], [role="menuitem"]')) {
      return
    }
    navigate(projectEntryPath(project))
  }

  // Handlers for modal
  function openCreateModal() {
    setEditingProject(null)
    const preset = INDUSTRIAL_PRESETS[projects.length % INDUSTRIAL_PRESETS.length]
    setForm({
      name: '',
      code: '',
      description: '',
      status: 'STOPPED',
      thumbnailUrl: preset.thumb,
    })
    setError('')
    setPendingImage(null)
    setImagePreviewUrl('')
    setShowModal(true)
  }

  function openEditModal(project: Project) {
    setEditingProject(project)
    setForm({
      name: project.name,
      code: project.code || '',
      description: project.description || '',
      status: (project.status?.toUpperCase() as ProjectStatusType) || 'STOPPED',
      thumbnailUrl: project.thumbnailUrl || INDUSTRIAL_PRESETS[0].thumb,
    })
    setError('')
    setPendingImage(null)
    setImagePreviewUrl('')
    setShowModal(true)
  }

  function closeProjectModal() {
    if (saving) return
    setShowModal(false)
    setPendingImage(null)
    setImagePreviewUrl('')
    setIsDraggingImage(false)
  }

  function selectImage(file?: File) {
    setIsDraggingImage(false)
    if (!file) return
    if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
      setError('Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.')
      return
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setError('Ảnh không được vượt quá 5 MB.')
      return
    }

    setError('')
    setPendingImage(file)
    setImagePreviewUrl(URL.createObjectURL(file))
  }

  function selectPreset(thumbnailUrl: string) {
    setPendingImage(null)
    setImagePreviewUrl('')
    setForm((current) => ({ ...current, thumbnailUrl }))
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    setError('')

    const payload: ProjectPayload = editingProject
      ? {
          name: form.name.trim(),
          description: form.description.trim(),
          status: form.status,
          thumbnailUrl: form.thumbnailUrl,
        }
      : {
          name: form.name.trim(),
          code: form.code.trim() || undefined,
          description: form.description.trim(),
          status: form.status,
          thumbnailUrl: form.thumbnailUrl,
        }

    try {
      let savedProject: Project
      if (editingProject) {
        savedProject = await update.mutateAsync({ id: editingProject.id, payload })
      } else {
        savedProject = await create.mutateAsync(payload)
        setEditingProject(savedProject)
      }

      if (pendingImage) {
        savedProject = await uploadThumbnail.mutateAsync({ id: savedProject.id, image: pendingImage })
      }

      if (editingProject) {
        toast.success(`Đã cập nhật dự án "${savedProject.name}" thành công!`)
      } else {
        toast.success(`Đã tạo dự án "${savedProject.name}" thành công!`)
      }

      setShowModal(false)
      setPendingImage(null)
      setImagePreviewUrl('')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể lưu dự án.'
      setError(msg)
      toast.error(msg)
    }
  }

  async function confirmDelete() {
    if (!deletingProject) return
    try {
      await remove.mutateAsync(deletingProject.id)
      toast.success(`Đã xóa dự án "${deletingProject.name}" thành công!`)
      setDeletingProject(null)
    } catch (requestError) {
      const msg = requestError instanceof Error ? requestError.message : 'Không thể xóa dự án.'
      setError(msg)
      toast.error(msg)
    }
  }

  async function handleToggleProjectStatus() {
    if (!statusTargetProject) return
    const nextStatus: ProjectStatusType = statusTargetProject.status === 'RUNNING' ? 'STOPPED' : 'RUNNING'
    setError('')
    try {
      await update.mutateAsync({
        id: statusTargetProject.id,
        payload: { status: nextStatus },
      })
      toast.success(
        nextStatus === 'RUNNING'
          ? `Đã khởi động dự án "${statusTargetProject.name}" thành công!`
          : `Đã dừng dự án "${statusTargetProject.name}" thành công!`,
      )
      setStatusTargetProject(null)
    } catch (requestError) {
      const msg = requestError instanceof Error ? requestError.message : 'Không thể thay đổi trạng thái dự án.'
      setError(msg)
      toast.error(msg)
    }
  }

  async function handleTogglePublication() {
    if (!publicationTargetProject) return
    const wasPublished = Boolean(publicationTargetProject.publishedAt)
    setError('')
    try {
      if (wasPublished) {
        await unpublish.mutateAsync(publicationTargetProject.id)
        toast.success(`Đã gỡ xuất bản dự án "${publicationTargetProject.name}".`)
      } else {
        await publish.mutateAsync(publicationTargetProject.id)
        toast.success(`Đã xuất bản dự án "${publicationTargetProject.name}".`)
      }
      setPublicationTargetProject(null)
    } catch (requestError) {
      const msg = requestError instanceof Error ? requestError.message : 'Không thể thay đổi trạng thái xuất bản.'
      setError(msg)
      toast.error(msg)
    }
  }

  // Toggle sort order or field
  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortOrder('desc')
    }
  }

  const newProjectButton = canCreate ? (
    <Button type="button" onClick={openCreateModal} className="gap-2 font-semibold shadow-sm">
      <Plus size={18} className="stroke-[2.5]" />
      <span>{t('projects.newProjectBtn')}</span>
    </Button>
  ) : null

  return (
    <DashboardLayout breadcrumb={t('projects.breadcrumb')} contentClassName="h-full flex flex-col">
      <div className="flex-1 flex flex-col space-y-5 min-h-0">
        {/* Error notification banner */}
        {(error || projectsError) && (
          <div
            role="alert"
            className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 shrink-0 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            <span>{error || projectsError}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setError('')}
              className="h-6 w-6 text-rose-600 hover:text-rose-900 hover:bg-rose-100 dark:text-rose-400 dark:hover:text-white dark:hover:bg-rose-900/40"
            >
              <X size={16} />
            </Button>
          </div>
        )}

        {/* FILTER, SEARCH & VIEW CONTROLS */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
          {/* Search Box */}
          <div className="relative flex-1 max-w-sm">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <Input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder={t('projects.searchPlaceholder')}
              className="pl-10 pr-9 bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 hover:border-slate-400 focus-visible:border-blue-500 dark:bg-[#0b1324] dark:border-slate-800 dark:text-slate-200 dark:placeholder:text-slate-500"
            />
            {search && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setSearch('')}
                className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={14} />
              </Button>
            )}
          </div>

          {/* Right Filters & View Toggles */}
          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Status Select */}
            <div className="w-[140px]">
              <Select
                value={statusFilter}
                onValueChange={(val) => {
                  setStatusFilter(val)
                  setPage(1)
                }}
              >
                <SelectTrigger className="bg-white text-sm font-medium dark:bg-[#0b1324]">
                  <SelectValue placeholder={t('projects.status.all')} />
                </SelectTrigger>
                <SelectContent className="text-sm">
                  <SelectItem value="ALL" className="text-sm">
                    {t('projects.status.all')}
                  </SelectItem>
                  <SelectItem value="RUNNING" className="text-sm">
                    {t('projects.status.running')}
                  </SelectItem>
                  <SelectItem value="STOPPED" className="text-sm">
                    {t('projects.status.stopped')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Sort Select */}
            <div className="w-[150px]">
              <Select
                value={`${sortField}-${sortOrder}`}
                onValueChange={(val) => {
                  const [field, order] = val.split('-') as [SortField, SortOrder]
                  setSortField(field)
                  setSortOrder(order)
                }}
              >
                <SelectTrigger className="bg-white text-left text-sm font-medium dark:bg-[#0b1324] [&>span]:text-left">
                  <SelectValue placeholder={t('projects.sort.label')} />
                </SelectTrigger>
                <SelectContent className="text-sm">
                  <SelectItem value="updatedAt-desc" className="text-sm">
                    {t('projects.sort.updatedDesc')}
                  </SelectItem>
                  <SelectItem value="updatedAt-asc" className="text-sm">
                    {t('projects.sort.updatedAsc')}
                  </SelectItem>
                  <SelectItem value="tags-desc" className="text-sm">
                    {t('projects.sort.tagsDesc')}
                  </SelectItem>
                  <SelectItem value="screens-desc" className="text-sm">
                    {t('projects.sort.screensDesc')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* View Mode Toggle: Table or Grid */}
            <div className="flex items-center bg-slate-100 border border-slate-200 dark:bg-[#0b1324] dark:border-slate-800 rounded-xl p-1">
              <Button
                type="button"
                variant={viewMode === 'table' ? 'default' : 'ghost'}
                size="icon"
                onClick={() => setViewMode('table')}
                aria-label="Table View"
                title="Table View"
                className={`h-7 w-7 ${
                  viewMode === 'table'
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <List size={16} />
              </Button>
              <Button
                type="button"
                variant={viewMode === 'grid' ? 'default' : 'ghost'}
                size="icon"
                onClick={() => setViewMode('grid')}
                aria-label="Grid View"
                title="Grid View"
                className={`h-7 w-7 ${
                  viewMode === 'grid'
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <LayoutGrid size={16} />
              </Button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => void loadProjects(true)}
              disabled={loading || refreshing}
              aria-label="Làm mới danh sách dự án"
              title="Làm mới danh sách dự án"
            >
              <RefreshCw size={16} className={refreshing ? 'animate-spin' : undefined} />
            </Button>

            {newProjectButton}
          </div>
        </div>

        {/* 3. CONTENT AREA: TABLE VIEW (FULL SCREEN) OR GRID VIEW */}
        {loading ? (
          <div className="flex-1 min-h-[300px] rounded-2xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-[#0b1324] p-16 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-3" />
            <p className="text-sm font-medium">{t('projects.loading')}</p>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="flex-1 min-h-[300px] rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 dark:border-slate-800 dark:bg-[#0b1324]/50 p-16 flex flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400">
            <Folder size={40} className="mx-auto mb-3.5 text-slate-400 dark:text-slate-600" />
            <h3 className="text-base font-semibold text-slate-800 dark:text-slate-300">{t('projects.empty.title')}</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              {t('projects.empty.description')}
            </p>
            {canCreate && (
              <Button type="button" onClick={openCreateModal} className="mt-4 gap-1.5 text-white" size="sm">
                <Plus size={15} /> {t('projects.empty.createBtn')}
              </Button>
            )}
          </div>
        ) : viewMode === 'table' ? (
          /* TABLE VIEW - FULL MÀN HÌNH (STRETCHES FULL AVAILABLE HEIGHT & WIDTH) */
          <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-[#0b1324] overflow-hidden shadow-sm">
            <Table wrapperClassName="flex-1 overflow-auto min-h-[350px]" className="w-full min-w-[1050px] text-left">
              <TableHeader className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 dark:bg-[#09101d] dark:border-slate-800/90 backdrop-blur shadow-xs">
                <TableRow className="border-b border-slate-200 dark:border-slate-800/90 hover:bg-transparent">
                  <TableHead className="py-3.5 px-4 font-semibold text-slate-600 dark:text-slate-400 min-w-[240px] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-200 transition cursor-pointer"
                    >
                      <span>{t('projects.columns.name')}</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </TableHead>
                  <TableHead className="py-3.5 px-4 font-semibold text-slate-600 dark:text-slate-400 min-w-[200px] whitespace-nowrap">
                    {t('projects.columns.description')}
                  </TableHead>
                  <TableHead className="py-3.5 px-4 font-semibold text-slate-600 dark:text-slate-400 min-w-[120px] whitespace-nowrap">
                    {t('projects.columns.status')}
                  </TableHead>
                  <TableHead className="py-3.5 px-4 font-semibold text-slate-400 min-w-[90px] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('screens')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-200 transition cursor-pointer"
                    >
                      <span>{t('projects.columns.screens')}</span>
                    </button>
                  </TableHead>
                  <TableHead className="py-3.5 px-4 font-semibold text-slate-400 min-w-[80px] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('tags')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-200 transition cursor-pointer"
                    >
                      <span>{t('projects.columns.tags')}</span>
                    </button>
                  </TableHead>
                  <TableHead className="py-3.5 px-4 font-semibold text-slate-400 min-w-[140px] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('updatedAt')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-200 transition cursor-pointer"
                    >
                      <span>{t('projects.columns.lastUpdated')}</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </TableHead>
                  <TableHead className="py-3.5 px-4 font-semibold text-slate-400 min-w-[140px] whitespace-nowrap">
                    {t('projects.columns.members')}
                  </TableHead>
                  <TableHead className="py-3.5 px-4 font-semibold text-right text-slate-400 min-w-[80px] whitespace-nowrap">
                    {t('projects.columns.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedProjects.map((project) => {
                  const dateInfo = formatProjectDate(project.updatedAt || project.createdAt)
                  const isOperator = user?.role === 'OPERATOR'
                  const canManage =
                    user?.role === 'ADMIN' ||
                    (user?.role === 'ENGINEER' && (project.ownerId === user.id || project.accessPermission === 'ADMIN'))

                  return (
                    <TableRow
                      key={project.id}
                      className={cn(
                        'transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/30',
                        canOpenDesigner && 'cursor-pointer',
                      )}
                      onClick={(e) => handleRowClick(e, project)}
                      onKeyDown={(e) => {
                        if (canOpenDesigner && e.key === 'Enter') {
                          navigate(projectEntryPath(project))
                        }
                      }}
                      tabIndex={canOpenDesigner ? 0 : undefined}
                    >
                      {/* Name & Thumbnail */}
                      <TableCell className="py-3 px-4">
                        <div className="flex items-center gap-3.5 min-w-[200px]">
                          <ProjectDesignerLink
                            project={project}
                            enabled={canOpenDesigner}
                            className="shrink-0 block"
                            title="Mở Designer"
                          >
                            <ProjectThumbnail
                              src={project.thumbnailUrl}
                              alt={project.name}
                              presetName={project.name}
                              className={cn(
                                'w-12 h-12 rounded-xl shrink-0 transition-opacity',
                                canOpenDesigner && 'cursor-pointer hover:opacity-90',
                              )}
                            />
                          </ProjectDesignerLink>
                          <div className="min-w-0">
                            <ProjectDesignerLink
                              project={project}
                              enabled={canOpenDesigner}
                              className={cn(
                                'text-sm font-semibold text-slate-900 dark:text-white transition-colors block truncate max-w-[160px]',
                                canOpenDesigner && 'hover:text-blue-600 dark:hover:text-blue-400',
                              )}
                            >
                              {project.name}
                            </ProjectDesignerLink>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono block mt-0.5 tracking-wide">
                              {project.code}
                            </span>
                          </div>
                        </div>
                      </TableCell>

                      {/* Description */}
                      <TableCell className="py-3 px-4">
                        <div
                          className="text-xs text-slate-600 dark:text-slate-400 max-w-[220px] line-clamp-2 leading-relaxed"
                          title={project.description || ''}
                        >
                          {project.description || 'Không có mô tả.'}
                        </div>
                      </TableCell>

                      {/* Status */}
                      <TableCell className="py-3 px-4 whitespace-nowrap">
                        <div className="flex flex-wrap gap-1.5">
                          <StatusBadge status={project.status} />
                          <PublicationBadge publishedAt={project.publishedAt} />
                        </div>
                      </TableCell>

                      {/* Screens */}
                      <TableCell className="py-3 px-4 whitespace-nowrap">
                        <ProjectDesignerLink
                          project={project}
                          enabled={canOpenDesigner}
                          className={cn(
                            'text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors inline-flex items-center gap-1',
                            canOpenDesigner && 'hover:text-blue-600 dark:hover:text-blue-400',
                          )}
                          title="Xem chi tiết màn hình"
                        >
                          <span>{project._count?.screens ?? 0}</span>
                        </ProjectDesignerLink>
                      </TableCell>

                      {/* Tags */}
                      <TableCell className="py-3 px-4 whitespace-nowrap">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {project.tagsCount}
                        </span>
                      </TableCell>

                      {/* Last Updated */}
                      <TableCell className="py-3 px-4 whitespace-nowrap">
                        <div>
                          <div className="text-xs text-slate-700 dark:text-slate-300 font-medium">{dateInfo.date}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{dateInfo.time}</div>
                        </div>
                      </TableCell>

                      {/* Members Avatar Group */}
                      <TableCell className="py-3 px-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <ProjectMembersAvatarGroup
                          project={project}
                          canManage={canManage}
                          onManageMembers={setMembersProject}
                        />
                      </TableCell>

                      {/* Actions Dropdown */}
                      <TableCell
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isOperator ? (
                          <OperatorRuntimeLink project={project} />
                        ) : canManage ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                                aria-label={t('projects.columns.actions')}
                              >
                                <MoreHorizontal size={17} />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              <DropdownMenuItem
                                onClick={() => setMembersProject(project)}
                                className="flex items-center gap-2.5 cursor-pointer"
                              >
                                <UserCog size={14} />
                                <span>{t('projects.actions.members')}</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => openEditModal(project)}
                                className="flex items-center gap-2.5 cursor-pointer"
                              >
                                <Pencil size={14} />
                                <span>{t('projects.actions.edit')}</span>
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              {project.status === 'RUNNING' ? (
                                <DropdownMenuItem
                                  onClick={() => setStatusTargetProject(project)}
                                  className="flex items-center gap-2.5 text-amber-600 focus:text-amber-700 focus:bg-amber-50 dark:text-amber-400 dark:focus:text-amber-300 dark:focus:bg-amber-950/40 cursor-pointer"
                                >
                                  <Square size={14} className="fill-current" />
                                  <span>{t('projects.actions.stop')}</span>
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem
                                  onClick={() => setStatusTargetProject(project)}
                                  className="flex items-center gap-2.5 text-emerald-600 focus:text-emerald-700 focus:bg-emerald-50 dark:text-emerald-400 dark:focus:text-emerald-300 dark:focus:bg-emerald-950/40 cursor-pointer"
                                >
                                  <Play size={14} className="fill-current" />
                                  <span>{t('projects.actions.start')}</span>
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              {project.publishedAt && (
                                <DropdownMenuItem asChild className="flex cursor-pointer items-center gap-2.5">
                                  <Link to={`/runtime/${project.id}`}>
                                    <Eye size={14} />
                                    <span>Mở bản xuất bản</span>
                                  </Link>
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                onClick={() => setPublicationTargetProject(project)}
                                className="flex items-center gap-2.5 cursor-pointer"
                              >
                                <Upload size={14} />
                                <span>{project.publishedAt ? 'Gỡ xuất bản' : 'Xuất bản'}</span>
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => setDeletingProject(project)}
                                className="flex items-center gap-2.5 text-rose-600 focus:text-rose-700 focus:bg-rose-50 dark:text-rose-400 dark:focus:text-rose-300 dark:focus:bg-rose-950/40 cursor-pointer"
                              >
                                <Trash2 size={14} className="text-rose-600 dark:text-rose-400" />
                                <span>{t('projects.actions.delete')}</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>

            {/* 4. PINNED PAGINATION FOOTER */}
            {filteredProjects.length > 0 && (
              <div className="shrink-0 border-t border-slate-200 bg-slate-50/90 dark:border-slate-800/80 dark:bg-[#09101d]/80 backdrop-blur px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
                {/* Showing Range */}
                <div>
                  {t('pagination.showing', {
                    from: (safePage - 1) * pageSize + 1,
                    to: Math.min(safePage * pageSize, filteredProjects.length),
                    total: filteredProjects.length,
                    items: t('pagination.projects'),
                  })}
                </div>

                {/* Controls */}
                <div className="flex items-center gap-4">
                  {/* Page Buttons */}
                  <Pagination className="mx-0 w-auto">
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious
                          disabled={safePage <= 1}
                          onClick={() => setPage(safePage - 1)}
                          aria-label={t('pagination.goToPrevious')}
                        />
                      </PaginationItem>

                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                        <PaginationItem key={num}>
                          <PaginationLink isActive={num === safePage} onClick={() => setPage(num)}>
                            {num}
                          </PaginationLink>
                        </PaginationItem>
                      ))}

                      <PaginationItem>
                        <PaginationNext
                          disabled={safePage >= totalPages}
                          onClick={() => setPage(safePage + 1)}
                          aria-label={t('pagination.goToNext')}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>

                  {/* Rows Per Page Dropdown - Mặc định 20 */}
                  <div className="w-[105px]">
                    <Select
                      value={String(pageSize)}
                      onValueChange={(val) => {
                        setPageSize(Number(val))
                        setPage(1)
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder={t('pagination.perPage', { count: pageSize })} />
                      </SelectTrigger>
                      <SelectContent align="end">
                        <SelectItem value="10">{t('pagination.perPage', { count: 10 })}</SelectItem>
                        <SelectItem value="20">{t('pagination.perPage', { count: 20 })}</SelectItem>
                        <SelectItem value="50">{t('pagination.perPage', { count: 50 })}</SelectItem>
                        <SelectItem value="100">{t('pagination.perPage', { count: 100 })}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* GRID VIEW */
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {paginatedProjects.map((project) => {
                const dateInfo = formatProjectDate(project.updatedAt || project.createdAt)
                const isOperator = user?.role === 'OPERATOR'
                const canManage =
                  user?.role === 'ADMIN' ||
                  (user?.role === 'ENGINEER' && (project.ownerId === user.id || project.accessPermission === 'ADMIN'))

                return (
                  <Card
                    key={project.id}
                    className={cn(
                      'overflow-hidden hover:border-blue-400 dark:hover:border-slate-700 transition-all flex flex-col group shadow-sm bg-white dark:bg-[#0b1324] border border-slate-200 dark:border-slate-800/80',
                      canOpenDesigner && 'cursor-pointer',
                    )}
                    onClick={(e) => handleRowClick(e, project)}
                    onKeyDown={(e) => {
                      if (canOpenDesigner && e.key === 'Enter') {
                        navigate(projectEntryPath(project))
                      }
                    }}
                    tabIndex={canOpenDesigner ? 0 : undefined}
                  >
                    {/* Banner Image */}
                    <ProjectDesignerLink
                      project={project}
                      enabled={canOpenDesigner}
                      className={cn(
                        'relative h-32 w-full overflow-hidden bg-slate-100 dark:bg-slate-900 block group-hover:opacity-95 transition-opacity',
                        canOpenDesigner && 'cursor-pointer',
                      )}
                      title="Mở Designer"
                    >
                      <ProjectThumbnail
                        src={project.thumbnailUrl}
                        alt={project.name}
                        presetName={project.name}
                        className="w-full h-full rounded-none"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-black/20 dark:from-[#0b1324] dark:via-transparent dark:to-black/40" />

                      {/* Status badge in top right */}
                      <div className="absolute top-3 right-3 flex flex-col items-end gap-1 pointer-events-none">
                        <StatusBadge status={project.status} />
                        <PublicationBadge publishedAt={project.publishedAt} />
                      </div>

                      {/* Code badge in top left */}
                      <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-md px-2 py-0.5 rounded text-[10px] font-mono text-white border border-white/10 pointer-events-none">
                        {project.code}
                      </div>
                    </ProjectDesignerLink>

                    {/* Body Content */}
                    <CardContent className="p-4 flex-1 flex flex-col justify-between">
                      <div>
                        <ProjectDesignerLink
                          project={project}
                          enabled={canOpenDesigner}
                          className={cn(
                            'text-base font-bold text-slate-900 dark:text-white transition-colors truncate block',
                            canOpenDesigner && 'hover:text-blue-600 dark:hover:text-blue-400',
                          )}
                        >
                          {project.name}
                        </ProjectDesignerLink>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 min-h-8">
                          {project.description || 'Không có mô tả.'}
                        </p>
                      </div>

                      {/* Metrics Row */}
                      <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800/80 grid grid-cols-2 gap-2 text-center text-xs">
                        <div className="bg-slate-50 border border-slate-200/80 dark:border-transparent dark:bg-[#070d18] rounded-xl p-2">
                          <div className="flex items-center justify-center gap-1.5 text-slate-500 dark:text-slate-400 text-[11px] mb-0.5">
                            <Layers size={13} />
                            <span>{t('projects.columns.screens')}</span>
                          </div>
                          <strong className="text-sm text-slate-800 dark:text-slate-200">
                            {project._count?.screens ?? 0}
                          </strong>
                        </div>
                        <div className="bg-slate-50 border border-slate-200/80 dark:border-transparent dark:bg-[#070d18] rounded-xl p-2">
                          <div className="flex items-center justify-center gap-1.5 text-slate-500 dark:text-slate-400 text-[11px] mb-0.5">
                            <Tag size={13} />
                            <span>{t('projects.columns.tags')}</span>
                          </div>
                          <strong className="text-sm text-slate-800 dark:text-slate-200">{project.tagsCount}</strong>
                        </div>
                      </div>

                      {/* Members & Last update footer */}
                      <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <div onClick={(e) => e.stopPropagation()}>
                          <ProjectMembersAvatarGroup
                            project={project}
                            canManage={canManage}
                            onManageMembers={setMembersProject}
                            avatarSize="sm"
                          />
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">{dateInfo.date}</span>
                      </div>

                      {/* Action buttons */}
                      {isOperator ? (
                        <div
                          className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800/60 flex items-center justify-end"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <OperatorRuntimeLink project={project} />
                        </div>
                      ) : canManage ? (
                        <div
                          className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800/60 flex items-center justify-end gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setMembersProject(project)}
                            className="h-8 w-8 text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800"
                            title={t('projects.actions.members')}
                            aria-label={`Quản lý thành viên ${project.name}`}
                          >
                            <UserCog size={14} />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => openEditModal(project)}
                            className="h-8 w-8 text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800"
                            title={t('projects.actions.edit')}
                          >
                            <Pencil size={14} />
                          </Button>
                          {project.status === 'RUNNING' ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => setStatusTargetProject(project)}
                              className="h-8 w-8 text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:text-amber-300 dark:hover:bg-amber-950/40"
                              title={t('projects.actions.stop')}
                              aria-label={`Dừng dự án ${project.name}`}
                            >
                              <Square size={14} className="fill-current" />
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => setStatusTargetProject(project)}
                              className="h-8 w-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:text-emerald-300 dark:hover:bg-emerald-950/40"
                              title={t('projects.actions.start')}
                              aria-label={`Bắt đầu dự án ${project.name}`}
                            >
                              <Play size={14} className="fill-current" />
                            </Button>
                          )}
                          {project.publishedAt && (
                            <Button
                              asChild
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-blue-600 hover:bg-blue-50 hover:text-blue-700 dark:text-blue-400 dark:hover:bg-blue-950/40"
                              title="Mở bản xuất bản"
                            >
                              <Link to={`/runtime/${project.id}`} aria-label={`Mở bản xuất bản ${project.name}`}>
                                <Eye size={14} />
                              </Link>
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setPublicationTargetProject(project)}
                            className="h-8 w-8 text-blue-600 hover:bg-blue-50 hover:text-blue-700 dark:text-blue-400 dark:hover:bg-blue-950/40"
                            title={project.publishedAt ? 'Gỡ xuất bản' : 'Xuất bản'}
                            aria-label={`${project.publishedAt ? 'Gỡ xuất bản' : 'Xuất bản'} ${project.name}`}
                          >
                            <Upload size={14} />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeletingProject(project)}
                            className="h-8 w-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:text-rose-300 dark:hover:bg-rose-950/40"
                            title={t('projects.actions.delete')}
                          >
                            <Trash2 size={14} className="text-rose-600 dark:text-rose-400" />
                          </Button>
                        </div>
                      ) : null}
                    </CardContent>
                  </Card>
                )
              })}
            </div>

            {/* Pagination for Grid View */}
            {filteredProjects.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-[#0b1324] px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400 shadow-xs">
                <div>
                  {t('pagination.showing', {
                    from: (safePage - 1) * pageSize + 1,
                    to: Math.min(safePage * pageSize, filteredProjects.length),
                    total: filteredProjects.length,
                    items: t('pagination.projects'),
                  })}
                </div>

                <div className="flex items-center gap-4">
                  <Pagination className="mx-0 w-auto">
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious
                          disabled={safePage <= 1}
                          onClick={() => setPage(safePage - 1)}
                          aria-label={t('pagination.goToPrevious')}
                        />
                      </PaginationItem>
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                        <PaginationItem key={num}>
                          <PaginationLink isActive={num === safePage} onClick={() => setPage(num)}>
                            {num}
                          </PaginationLink>
                        </PaginationItem>
                      ))}
                      <PaginationItem>
                        <PaginationNext
                          disabled={safePage >= totalPages}
                          onClick={() => setPage(safePage + 1)}
                          aria-label={t('pagination.goToNext')}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>

                  <div className="w-[105px]">
                    <Select
                      value={String(pageSize)}
                      onValueChange={(val) => {
                        setPageSize(Number(val))
                        setPage(1)
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder={t('pagination.perPage', { count: pageSize })} />
                      </SelectTrigger>
                      <SelectContent align="end">
                        <SelectItem value="10">{t('pagination.perPage', { count: 10 })}</SelectItem>
                        <SelectItem value="20">{t('pagination.perPage', { count: 20 })}</SelectItem>
                        <SelectItem value="50">{t('pagination.perPage', { count: 50 })}</SelectItem>
                        <SelectItem value="100">{t('pagination.perPage', { count: 100 })}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 5. CREATE / EDIT PROJECT DIALOG (SHADCN DIALOG) */}
      <Dialog
        open={showModal}
        onOpenChange={(open) => {
          if (!open) closeProjectModal()
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingProject ? t('projects.createModal.editTitle') : t('projects.createModal.createTitle')}
            </DialogTitle>
            <DialogDescription>{t('projects.createModal.subtitle')}</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            {editingProject ? (
              /* Name (Full Width when editing) */
              <div className="space-y-1.5">
                <Label required>{t('projects.createModal.nameLabel')}</Label>
                <Input
                  required
                  minLength={1}
                  maxLength={150}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder={t('projects.createModal.namePlaceholder')}
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Name */}
                <div className="space-y-1.5">
                  <Label required>{t('projects.createModal.nameLabel')}</Label>
                  <Input
                    required
                    minLength={1}
                    maxLength={150}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder={t('projects.createModal.namePlaceholder')}
                  />
                </div>

                {/* Code */}
                <div className="space-y-1.5">
                  <Label>{t('projects.createModal.codeLabel')}</Label>
                  <Input
                    maxLength={50}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder={t('projects.createModal.codePlaceholder')}
                    className="font-mono"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>{t('table.status')}</Label>
              <Select
                value={form.status}
                onValueChange={(status: ProjectStatusType) => setForm((current) => ({ ...current, status }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="STOPPED">{t('projects.status.stopped')}</SelectItem>
                  <SelectItem value="RUNNING">{t('projects.status.running')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Thumbnail Selector */}
            <div className="space-y-1.5">
              <Label>{t('projects.createModal.imageLabel')}</Label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  onDragEnter={(event) => {
                    event.preventDefault()
                    setIsDraggingImage(true)
                  }}
                  onDragOver={(event) => event.preventDefault()}
                  onDragLeave={() => setIsDraggingImage(false)}
                  onDrop={(event) => {
                    event.preventDefault()
                    selectImage(event.dataTransfer.files[0])
                  }}
                  className={`relative flex aspect-square cursor-pointer items-center justify-center overflow-hidden rounded-md border-2 border-dashed transition-all ${
                    isDraggingImage
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/15'
                      : pendingImage
                        ? 'border-blue-500 ring-2 ring-blue-500/30'
                        : 'border-slate-300 bg-slate-50 hover:border-blue-500 hover:bg-blue-50/50 dark:border-slate-600 dark:bg-slate-900/60 dark:hover:bg-blue-500/10'
                  }`}
                  title={t('projects.createModal.imageUploadTitle')}
                  aria-label={t('projects.createModal.imageUploadTitle')}
                >
                  {imagePreviewUrl || form.thumbnailUrl.startsWith('/uploads/') ? (
                    <>
                      <img
                        src={imagePreviewUrl || resolveApiAssetUrl(form.thumbnailUrl)}
                        alt={t('projects.createModal.selectedImageAlt')}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity hover:opacity-100">
                        <ImagePlus size={21} className="text-white" />
                      </span>
                    </>
                  ) : (
                    <ImagePlus size={24} className="text-slate-400" />
                  )}
                </button>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(event) => {
                    selectImage(event.target.files?.[0])
                    event.target.value = ''
                  }}
                />
                {INDUSTRIAL_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => selectPreset(preset.thumb)}
                    className={`relative rounded-md overflow-hidden aspect-square border-2 transition-all group cursor-pointer ${
                      form.thumbnailUrl === preset.thumb
                        ? 'border-blue-500 ring-2 ring-blue-500/30 scale-105'
                        : 'border-slate-200 hover:border-slate-400 dark:border-slate-800 dark:hover:border-slate-600 opacity-80 hover:opacity-100'
                    }`}
                    title={preset.name}
                  >
                    <img src={preset.thumb} alt={preset.name} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500">{t('projects.createModal.imageUploadHint')}</p>
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <Label>{t('projects.createModal.descriptionLabel')}</Label>
              <Textarea
                maxLength={1000}
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder={t('projects.createModal.descriptionPlaceholder')}
                className="resize-none"
              />
            </div>

            {error && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {error}
              </p>
            )}

            <DialogFooter className="gap-2 sm:gap-0">
              <Button type="button" variant="outline" onClick={closeProjectModal} disabled={saving}>
                {t('projects.createModal.cancel')}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving
                  ? t('projects.createModal.saving')
                  : editingProject
                    ? t('projects.createModal.submitUpdate')
                    : t('projects.createModal.submitCreate')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Project Members Dialog */}
      {membersProject && <ProjectMembersModal project={membersProject} onClose={() => setMembersProject(null)} />}

      {/* Delete Confirmation Alert Dialog (shadcn UI) */}
      <AlertDialog open={Boolean(deletingProject)} onOpenChange={(open) => !open && setDeletingProject(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('projects.deleteModal.title')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('projects.deleteModal.description', { name: deletingProject?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>{t('projects.deleteModal.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void confirmDelete()
              }}
              disabled={isDeleting}
              className="bg-rose-600 hover:bg-rose-500 text-white"
            >
              {isDeleting ? t('projects.deleteModal.deleting') : t('projects.deleteModal.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Start / Stop Project Confirmation Dialog (shadcn UI) */}
      <AlertDialog open={Boolean(statusTargetProject)} onOpenChange={(open) => !open && setStatusTargetProject(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-2.5 mb-1">
              <span
                className={`p-2 rounded-xl flex items-center justify-center shrink-0 ${
                  statusTargetProject?.status === 'RUNNING'
                    ? 'bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400'
                    : 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
                }`}
              >
                {statusTargetProject?.status === 'RUNNING' ? (
                  <AlertTriangle size={20} />
                ) : (
                  <Play size={20} className="fill-current" />
                )}
              </span>
              <AlertDialogTitle>
                {statusTargetProject?.status === 'RUNNING'
                  ? t('projects.stopModal.title')
                  : t('projects.startModal.title')}
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-slate-600 dark:text-slate-400">
              {statusTargetProject?.status === 'RUNNING'
                ? t('projects.stopModal.description', { name: statusTargetProject?.name ?? '' })
                : t('projects.startModal.description', { name: statusTargetProject?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isUpdatingStatus}>
              {statusTargetProject?.status === 'RUNNING'
                ? t('projects.stopModal.cancel')
                : t('projects.startModal.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isUpdatingStatus}
              onClick={(e) => {
                e.preventDefault()
                void handleToggleProjectStatus()
              }}
              className={
                statusTargetProject?.status === 'RUNNING'
                  ? 'bg-amber-600 hover:bg-amber-700 text-white focus:ring-amber-600'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white focus:ring-emerald-600'
              }
            >
              {isUpdatingStatus
                ? t('projects.createModal.saving')
                : statusTargetProject?.status === 'RUNNING'
                  ? t('projects.stopModal.confirm')
                  : t('projects.startModal.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Publish / Unpublish Project Confirmation Dialog */}
      <AlertDialog
        open={Boolean(publicationTargetProject)}
        onOpenChange={(open) => !open && setPublicationTargetProject(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="mb-1 flex items-center gap-2.5">
              <span className="flex shrink-0 items-center justify-center rounded-md bg-blue-100 p-2 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                <Upload size={20} />
              </span>
              <AlertDialogTitle>
                {publicationTargetProject?.publishedAt ? 'Gỡ xuất bản dự án' : 'Xuất bản dự án'}
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription>
              {publicationTargetProject?.publishedAt
                ? `Runtime của “${publicationTargetProject.name}” sẽ không còn truy cập được.`
                : `Tạo runtime cho “${publicationTargetProject?.name ?? ''}”. Dữ liệu OPC UA chỉ được cập nhật khi dự án đang chạy.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isUpdatingPublication}>Hủy</AlertDialogCancel>
            <AlertDialogAction
              disabled={isUpdatingPublication}
              onClick={(event) => {
                event.preventDefault()
                void handleTogglePublication()
              }}
            >
              {isUpdatingPublication
                ? 'Đang xử lý…'
                : publicationTargetProject?.publishedAt
                  ? 'Gỡ xuất bản'
                  : 'Xuất bản'}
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
function PublicationBadge({ publishedAt }: { publishedAt?: string | null }) {
  return publishedAt ? (
    <Badge variant="outline" className="border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300">
      Đã xuất bản
    </Badge>
  ) : (
    <Badge variant="outline" className="text-muted-foreground">
      Bản nháp
    </Badge>
  )
}

function StatusBadge({ status }: { status?: string }) {
  const { t } = useTranslation()
  const st = (status || '').toUpperCase()

  if (st === 'RUNNING') {
    return (
      <Badge variant="active">
        <span className="w-1.5 h-1.5 rounded-full bg-[#10b981]" />
        <span>{t('projects.status.running')}</span>
      </Badge>
    )
  }

  // STOPPED or fallback
  return (
    <Badge variant="offline">
      <span className="w-1.5 h-1.5 rounded-full bg-[#94a3b8]" />
      <span>{t('projects.status.stopped')}</span>
    </Badge>
  )
}
