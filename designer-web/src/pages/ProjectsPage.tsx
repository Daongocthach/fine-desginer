import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Plus,
  Search,
  Folder,
  Clock,
  List,
  LayoutGrid,
  ArrowUpDown,
  MoreHorizontal,
  Pencil,
  Trash2,
  ExternalLink,
  Eye,
  X,
  Layers,
  Tag,
  UserCog,
  ImagePlus,
} from 'lucide-react'
import { resolveApiAssetUrl } from '../api/http-client'
import { projectsApi } from '../api/projects.api'
import { useAuth } from '../features/auth/use-auth'
import ProjectThumbnail from '../features/projects/ProjectThumbnail'
import ProjectMembersModal from '../features/projects/ProjectMembersModal'
import {
  INDUSTRIAL_PRESETS,
  formatProjectDate,
  getOwnerInitials,
  getAvatarColor,
} from '../features/projects/project-defaults'
import type { Project, ProjectPayload, ProjectStatusType } from '../features/projects/project.types'
import DashboardLayout from '../layouts/DashboardLayout'

// shadcn UI Primitives
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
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
  status: 'ACTIVE',
  thumbnailUrl: INDUSTRIAL_PRESETS[0].thumb,
}

const MAX_IMAGE_SIZE = 5 * 1024 * 1024
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export default function ProjectsPage() {
  const { user } = useAuth()
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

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
  const [isDeleting, setIsDeleting] = useState(false)

  const canCreate = user?.role === 'ADMIN' || user?.role === 'ENGINEER'

  // Load projects from the backend.
  useEffect(() => {
    projectsApi
      .list()
      .then(setProjects)
      .catch((requestError) =>
        setError(requestError instanceof Error ? requestError.message : 'Không thể tải danh sách dự án.'),
      )
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl)
    }
  }, [imagePreviewUrl])

  // Compute status metrics based on projects list
  const metrics = useMemo(() => {
    const total = projects.length
    let active = 0
    let warning = 0
    let offline = 0
    let archived = 0

    for (const p of projects) {
      const st = (p.status || '').toUpperCase()
      if (st === 'ACTIVE') active++
      else if (st === 'WARNING') warning++
      else if (st === 'OFFLINE') offline++
      else if (st === 'ARCHIVED') archived++
    }
    return { total, active, warning, offline, archived }
  }, [projects])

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

  // Handlers for modal
  function openCreateModal() {
    setEditingProject(null)
    const preset = INDUSTRIAL_PRESETS[projects.length % INDUSTRIAL_PRESETS.length]
    setForm({
      name: '',
      code: '',
      description: '',
      status: 'ACTIVE',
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
      status: (project.status?.toUpperCase() as ProjectStatusType) || 'ACTIVE',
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
    setSaving(true)
    setError('')

    const payload: ProjectPayload = {
      name: form.name.trim(),
      code: form.code.trim() || undefined,
      description: form.description.trim(),
      status: form.status,
      thumbnailUrl: form.thumbnailUrl,
    }

    try {
      let savedProject: Project
      if (editingProject) {
        savedProject = await projectsApi.update(editingProject.id, payload)
      } else {
        savedProject = await projectsApi.create(payload)
        setEditingProject(savedProject)
      }

      setProjects((prev) => {
        const exists = prev.some((item) => item.id === savedProject.id)
        return exists
          ? prev.map((item) => (item.id === savedProject.id ? savedProject : item))
          : [savedProject, ...prev]
      })

      if (pendingImage) {
        savedProject = await projectsApi.uploadThumbnail(savedProject.id, pendingImage)
        setProjects((prev) => prev.map((item) => (item.id === savedProject.id ? savedProject : item)))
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
    } finally {
      setSaving(false)
    }
  }

  async function confirmDelete() {
    if (!deletingProject) return
    setIsDeleting(true)
    try {
      await projectsApi.remove(deletingProject.id)
      setProjects((prev) => prev.filter((item) => item.id !== deletingProject.id))
      toast.success(`Đã xóa dự án "${deletingProject.name}" thành công!`)
      setDeletingProject(null)
    } catch (requestError) {
      const msg = requestError instanceof Error ? requestError.message : 'Không thể xóa dự án.'
      setError(msg)
      toast.error(msg)
    } finally {
      setIsDeleting(false)
    }
  }

  const handleMemberCountChange = useCallback((projectId: string, count: number) => {
    setProjects((items) =>
      items.map((item) => (item.id === projectId ? { ...item, _count: { ...item._count, members: count } } : item)),
    )
  }, [])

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
      <span>New Project</span>
    </Button>
  ) : null

  return (
    <DashboardLayout
      title="Projects"
      subtitle="Manage your industrial HMI projects. Create, edit and organize all projects in one place."
      breadcrumb="Overview > Projects"
      action={newProjectButton}
      contentClassName="h-full flex flex-col"
    >
      <div className="flex-1 flex flex-col space-y-5 min-h-0">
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

        {/* 1. TOP METRIC STATUS CARDS */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 shrink-0">
          {/* Card 1: Total Projects */}
          <Card
            onClick={() => setStatusFilter('ALL')}
            className={`cursor-pointer transition border ${
              statusFilter === 'ALL'
                ? 'bg-[#0e1b33] border-blue-600/60 shadow-sm shadow-blue-500/10 ring-1 ring-blue-500/30'
                : 'bg-[#0b1324] border-slate-800/80 hover:border-slate-700/80'
            }`}
          >
            <CardContent className="p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
                <Folder size={20} className="fill-blue-500/20" />
              </div>
              <div className="min-w-0">
                <div className="text-2xl font-bold text-white tracking-tight leading-none">{metrics.total}</div>
                <div className="text-xs text-slate-400 font-medium mt-1 truncate">Total Projects</div>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Active */}
          <Card
            onClick={() => setStatusFilter(statusFilter === 'ACTIVE' ? 'ALL' : 'ACTIVE')}
            className={`cursor-pointer transition border ${
              statusFilter === 'ACTIVE'
                ? 'bg-[#092218] border-emerald-600/60 shadow-sm shadow-emerald-500/10 ring-1 ring-emerald-500/30'
                : 'bg-[#0b1324] border-slate-800/80 hover:border-slate-700/80'
            }`}
          >
            <CardContent className="p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <span className="w-3 h-3 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
              </div>
              <div className="min-w-0">
                <div className="text-2xl font-bold text-white tracking-tight leading-none">{metrics.active}</div>
                <div className="text-xs text-slate-400 font-medium mt-1 truncate">Active</div>
              </div>
            </CardContent>
          </Card>

          {/* Card 3: Warning */}
          <Card
            onClick={() => setStatusFilter(statusFilter === 'WARNING' ? 'ALL' : 'WARNING')}
            className={`cursor-pointer transition border ${
              statusFilter === 'WARNING'
                ? 'bg-[#261b07] border-amber-600/60 shadow-sm shadow-amber-500/10 ring-1 ring-amber-500/30'
                : 'bg-[#0b1324] border-slate-800/80 hover:border-slate-700/80'
            }`}
          >
            <CardContent className="p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                <span className="w-3 h-3 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]" />
              </div>
              <div className="min-w-0">
                <div className="text-2xl font-bold text-white tracking-tight leading-none">{metrics.warning}</div>
                <div className="text-xs text-slate-400 font-medium mt-1 truncate">Warning</div>
              </div>
            </CardContent>
          </Card>

          {/* Card 4: Offline */}
          <Card
            onClick={() => setStatusFilter(statusFilter === 'OFFLINE' ? 'ALL' : 'OFFLINE')}
            className={`cursor-pointer transition border ${
              statusFilter === 'OFFLINE'
                ? 'bg-[#290d13] border-rose-600/60 shadow-sm shadow-rose-500/10 ring-1 ring-rose-500/30'
                : 'bg-[#0b1324] border-slate-800/80 hover:border-slate-700/80'
            }`}
          >
            <CardContent className="p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <span className="w-3 h-3 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.8)]" />
              </div>
              <div className="min-w-0">
                <div className="text-2xl font-bold text-white tracking-tight leading-none">{metrics.offline}</div>
                <div className="text-xs text-slate-400 font-medium mt-1 truncate">Offline</div>
              </div>
            </CardContent>
          </Card>

          {/* Card 5: Archived */}
          <Card
            onClick={() => setStatusFilter(statusFilter === 'ARCHIVED' ? 'ALL' : 'ARCHIVED')}
            className={`cursor-pointer transition border ${
              statusFilter === 'ARCHIVED'
                ? 'bg-[#151c2c] border-slate-600/60 shadow-sm shadow-slate-500/10 ring-1 ring-slate-500/30'
                : 'bg-[#0b1324] border-slate-800/80 hover:border-slate-700/80'
            }`}
          >
            <CardContent className="p-4 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-slate-800/80 border border-slate-700/60 text-slate-300 flex items-center justify-center shrink-0">
                <Clock size={19} />
              </div>
              <div className="min-w-0">
                <div className="text-2xl font-bold text-white tracking-tight leading-none">{metrics.archived}</div>
                <div className="text-xs text-slate-400 font-medium mt-1 truncate">Archived</div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 2. FILTER, SEARCH & VIEW CONTROLS */}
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
              placeholder="Search projects..."
              className="pl-10 pr-9 bg-[#0b1324] border-slate-800 hover:border-slate-700 focus-visible:border-blue-500"
            />
            {search && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setSearch('')}
                className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 text-slate-400 hover:text-slate-200"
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
                <SelectTrigger>
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Status</SelectItem>
                  <SelectItem value="ACTIVE">Active</SelectItem>
                  <SelectItem value="WARNING">Warning</SelectItem>
                  <SelectItem value="OFFLINE">Offline</SelectItem>
                  <SelectItem value="ARCHIVED">Archived</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Sort Select */}
            <div className="w-[190px]">
              <Select
                value={`${sortField}-${sortOrder}`}
                onValueChange={(val) => {
                  const [field, order] = val.split('-') as [SortField, SortOrder]
                  setSortField(field)
                  setSortOrder(order)
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="updatedAt-desc">Sort by: Last updated</SelectItem>
                  <SelectItem value="updatedAt-asc">Sort by: Oldest updated</SelectItem>
                  <SelectItem value="name-asc">Sort by: Name (A-Z)</SelectItem>
                  <SelectItem value="name-desc">Sort by: Name (Z-A)</SelectItem>
                  <SelectItem value="screens-desc">Sort by: Screens (High-Low)</SelectItem>
                  <SelectItem value="tags-desc">Sort by: Tags (High-Low)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* View Mode Toggle: Table or Grid */}
            <div className="flex items-center bg-[#0b1324] border border-slate-800 rounded-xl p-1">
              <Button
                type="button"
                variant={viewMode === 'table' ? 'default' : 'ghost'}
                size="icon"
                onClick={() => setViewMode('table')}
                aria-label="Table View"
                title="Table View"
                className="h-7 w-7"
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
                className="h-7 w-7"
              >
                <LayoutGrid size={16} />
              </Button>
            </div>
          </div>
        </div>

        {/* 3. CONTENT AREA: TABLE VIEW (FULL SCREEN) OR GRID VIEW */}
        {loading ? (
          <div className="flex-1 min-h-[300px] rounded-2xl border border-slate-800/80 bg-[#0b1324] p-16 flex flex-col items-center justify-center text-slate-400">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-3" />
            <p className="text-sm font-medium">Đang tải danh sách dự án...</p>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="flex-1 min-h-[300px] rounded-2xl border border-dashed border-slate-800 bg-[#0b1324]/50 p-16 flex flex-col items-center justify-center text-center text-slate-400">
            <Folder size={40} className="mx-auto mb-3.5 text-slate-600" />
            <h3 className="text-base font-semibold text-slate-300">Không tìm thấy dự án phù hợp</h3>
            <p className="mt-1 text-xs text-slate-400 max-w-sm mx-auto">
              Thử thay đổi từ khóa tìm kiếm hoặc bỏ chọn các bộ lọc trạng thái để xem dự án.
            </p>
            {canCreate && (
              <Button type="button" onClick={openCreateModal} className="mt-4 gap-1.5" size="sm">
                <Plus size={15} /> Tạo dự án mới
              </Button>
            )}
          </div>
        ) : viewMode === 'table' ? (
          /* TABLE VIEW - FULL MÀN HÌNH (STRETCHES FULL AVAILABLE HEIGHT & WIDTH) */
          <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-800/80 bg-[#0b1324] overflow-hidden shadow-sm">
            <div className="flex-1 overflow-auto min-h-[350px]">
              <Table className="w-full text-left">
                <TableHeader className="sticky top-0 z-10 bg-[#09101d] backdrop-blur shadow-sm">
                  <TableRow className="border-b border-slate-800/90 hover:bg-transparent">
                    <TableHead className="py-3.5 px-4 font-semibold text-slate-400">
                      <button
                        type="button"
                        onClick={() => handleSort('name')}
                        className="inline-flex items-center gap-1.5 hover:text-slate-200 transition cursor-pointer"
                      >
                        <span>Name</span>
                        <ArrowUpDown size={12} />
                      </button>
                    </TableHead>
                    <TableHead className="py-3.5 px-4 font-semibold text-slate-400">Description</TableHead>
                    <TableHead className="py-3.5 px-4 font-semibold text-slate-400">Status</TableHead>
                    <TableHead className="py-3.5 px-4 font-semibold text-slate-400">
                      <button
                        type="button"
                        onClick={() => handleSort('screens')}
                        className="inline-flex items-center gap-1.5 hover:text-slate-200 transition cursor-pointer"
                      >
                        <span>Screens</span>
                      </button>
                    </TableHead>
                    <TableHead className="py-3.5 px-4 font-semibold text-slate-400">
                      <button
                        type="button"
                        onClick={() => handleSort('tags')}
                        className="inline-flex items-center gap-1.5 hover:text-slate-200 transition cursor-pointer"
                      >
                        <span>Tags</span>
                      </button>
                    </TableHead>
                    <TableHead className="py-3.5 px-4 font-semibold text-slate-400">
                      <button
                        type="button"
                        onClick={() => handleSort('updatedAt')}
                        className="inline-flex items-center gap-1.5 hover:text-slate-200 transition cursor-pointer"
                      >
                        <span>Last Updated</span>
                        <ArrowUpDown size={12} />
                      </button>
                    </TableHead>
                    <TableHead className="py-3.5 px-4 font-semibold text-slate-400">Owner</TableHead>
                    <TableHead className="py-3.5 px-4 font-semibold text-right text-slate-400">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedProjects.map((project) => {
                    const dateInfo = formatProjectDate(project.updatedAt || project.createdAt)
                    const ownerName = project.owner?.displayName || project.owner?.email || 'Không xác định'
                    const initials = getOwnerInitials(ownerName)
                    const avatarStyle = getAvatarColor(initials)
                    const canManage =
                      user?.role === 'ADMIN' || project.ownerId === user?.id || project.accessPermission === 'ADMIN'

                    return (
                      <TableRow key={project.id}>
                        {/* Name & Thumbnail */}
                        <TableCell className="py-3 px-4">
                          <div className="flex items-center gap-3.5 min-w-[200px]">
                            <ProjectThumbnail
                              src={project.thumbnailUrl}
                              alt={project.name}
                              presetName={project.name}
                              className="w-12 h-12 rounded-xl shrink-0"
                            />
                            <div className="min-w-0">
                              <Link
                                to={`/projects/${project.id}`}
                                className="text-sm font-semibold text-white hover:text-blue-400 transition-colors block truncate max-w-[160px]"
                              >
                                {project.name}
                              </Link>
                              <span className="text-[11px] text-slate-400 font-mono block mt-0.5 tracking-wide">
                                {project.code}
                              </span>
                            </div>
                          </div>
                        </TableCell>

                        {/* Description */}
                        <TableCell className="py-3 px-4">
                          <div
                            className="text-xs text-slate-400 max-w-[220px] line-clamp-2 leading-relaxed"
                            title={project.description || ''}
                          >
                            {project.description || 'Không có mô tả.'}
                          </div>
                        </TableCell>

                        {/* Status */}
                        <TableCell className="py-3 px-4 whitespace-nowrap">
                          <StatusBadge status={project.status} />
                        </TableCell>

                        {/* Screens */}
                        <TableCell className="py-3 px-4 whitespace-nowrap">
                          <Link
                            to={`/projects/${project.id}`}
                            className="text-xs font-semibold text-slate-300 hover:text-blue-400 transition-colors inline-flex items-center gap-1"
                            title="Xem chi tiết màn hình"
                          >
                            <span>{project._count?.screens ?? 0}</span>
                          </Link>
                        </TableCell>

                        {/* Tags */}
                        <TableCell className="py-3 px-4 whitespace-nowrap">
                          <span className="text-xs font-semibold text-slate-300">{project.tagsCount}</span>
                        </TableCell>

                        {/* Last Updated */}
                        <TableCell className="py-3 px-4 whitespace-nowrap">
                          <div>
                            <div className="text-xs text-slate-300 font-medium">{dateInfo.date}</div>
                            <div className="text-[11px] text-slate-400 mt-0.5">{dateInfo.time}</div>
                          </div>
                        </TableCell>

                        {/* Owner */}
                        <TableCell className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold border ${avatarStyle.bg} ${avatarStyle.text} ${avatarStyle.border}`}
                            >
                              {initials}
                            </div>
                            <span className="text-xs font-medium text-slate-300 truncate max-w-[120px]">
                              {ownerName}
                            </span>
                          </div>
                        </TableCell>

                        {/* Actions Dropdown */}
                        <TableCell className="py-3 px-4 text-right whitespace-nowrap">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-slate-400 hover:text-white"
                                aria-label="Actions"
                              >
                                <MoreHorizontal size={17} />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              <DropdownMenuItem asChild>
                                <Link
                                  to={`/projects/${project.id}`}
                                  className="flex items-center gap-2.5 w-full cursor-pointer"
                                >
                                  <Eye size={14} />
                                  <span>Xem chi tiết</span>
                                </Link>
                              </DropdownMenuItem>

                              <DropdownMenuItem asChild>
                                <Link
                                  to={`/projects/${project.id}`}
                                  className="flex items-center gap-2.5 w-full cursor-pointer"
                                >
                                  <Layers size={14} />
                                  <span>Quản lý màn hình</span>
                                </Link>
                              </DropdownMenuItem>

                              {project._count?.screens && project._count.screens > 0 ? (
                                <DropdownMenuItem asChild>
                                  <Link
                                    to={`/designer/${project.id}-screen-1`}
                                    className="flex items-center gap-2.5 w-full cursor-pointer"
                                  >
                                    <ExternalLink size={14} />
                                    <span>Mở Designer</span>
                                  </Link>
                                </DropdownMenuItem>
                              ) : null}

                              {canManage && (
                                <>
                                  <DropdownMenuItem
                                    onClick={() => setMembersProject(project)}
                                    className="flex items-center gap-2.5 cursor-pointer"
                                  >
                                    <UserCog size={14} />
                                    <span>Quản lý thành viên</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => openEditModal(project)}
                                    className="flex items-center gap-2.5 cursor-pointer"
                                  >
                                    <Pencil size={14} />
                                    <span>Chỉnh sửa</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => setDeletingProject(project)}
                                    className="flex items-center gap-2.5 text-rose-400 focus:text-rose-300 focus:bg-rose-950/40 cursor-pointer"
                                  >
                                    <Trash2 size={14} />
                                    <span>Xóa dự án</span>
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>

            {/* 4. PINNED PAGINATION FOOTER */}
            {filteredProjects.length > 0 && (
              <div className="shrink-0 border-t border-slate-800/80 bg-[#09101d]/80 backdrop-blur px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
                {/* Showing Range */}
                <div>
                  Showing{' '}
                  <span className="text-slate-200 font-semibold">
                    {(safePage - 1) * pageSize + 1} - {Math.min(safePage * pageSize, filteredProjects.length)}
                  </span>{' '}
                  of <span className="text-slate-200 font-semibold">{filteredProjects.length}</span> projects
                </div>

                {/* Controls */}
                <div className="flex items-center gap-4">
                  {/* Page Buttons */}
                  <Pagination className="mx-0 w-auto">
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious disabled={safePage <= 1} onClick={() => setPage(safePage - 1)} />
                      </PaginationItem>

                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                        <PaginationItem key={num}>
                          <PaginationLink isActive={num === safePage} onClick={() => setPage(num)}>
                            {num}
                          </PaginationLink>
                        </PaginationItem>
                      ))}

                      <PaginationItem>
                        <PaginationNext disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)} />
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
                        <SelectValue placeholder="20 / page" />
                      </SelectTrigger>
                      <SelectContent align="end">
                        <SelectItem value="10">10 / page</SelectItem>
                        <SelectItem value="20">20 / page</SelectItem>
                        <SelectItem value="50">50 / page</SelectItem>
                        <SelectItem value="100">100 / page</SelectItem>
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
                const ownerName = project.owner?.displayName || project.owner?.email || 'Không xác định'
                const initials = getOwnerInitials(ownerName)
                const avatarStyle = getAvatarColor(initials)
                const canManage =
                  user?.role === 'ADMIN' || project.ownerId === user?.id || project.accessPermission === 'ADMIN'

                return (
                  <Card
                    key={project.id}
                    className="overflow-hidden hover:border-slate-700 transition-all flex flex-col group shadow-sm bg-[#0b1324] border-slate-800/80"
                  >
                    {/* Banner Image */}
                    <div className="relative h-32 w-full overflow-hidden bg-slate-900">
                      <ProjectThumbnail
                        src={project.thumbnailUrl}
                        alt={project.name}
                        presetName={project.name}
                        className="w-full h-full rounded-none"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0b1324] via-transparent to-black/40" />

                      {/* Status badge in top right */}
                      <div className="absolute top-3 right-3">
                        <StatusBadge status={project.status} />
                      </div>

                      {/* Code badge in top left */}
                      <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-md px-2 py-0.5 rounded text-[10px] font-mono text-slate-300 border border-white/10">
                        {project.code}
                      </div>
                    </div>

                    {/* Body Content */}
                    <CardContent className="p-4 flex-1 flex flex-col justify-between">
                      <div>
                        <Link
                          to={`/projects/${project.id}`}
                          className="text-base font-bold text-white hover:text-blue-400 transition-colors truncate block"
                        >
                          {project.name}
                        </Link>
                        <p className="mt-1 text-xs text-slate-400 line-clamp-2 min-h-8">
                          {project.description || 'Không có mô tả.'}
                        </p>
                      </div>

                      {/* Metrics Row */}
                      <div className="mt-4 pt-3 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-center text-xs">
                        <div className="bg-[#070d18] rounded-xl p-2">
                          <div className="flex items-center justify-center gap-1.5 text-slate-400 text-[11px] mb-0.5">
                            <Layers size={13} />
                            <span>Screens</span>
                          </div>
                          <strong className="text-sm text-slate-200">{project._count?.screens ?? 0}</strong>
                        </div>
                        <div className="bg-[#070d18] rounded-xl p-2">
                          <div className="flex items-center justify-center gap-1.5 text-slate-400 text-[11px] mb-0.5">
                            <Tag size={13} />
                            <span>Tags</span>
                          </div>
                          <strong className="text-sm text-slate-200">{project.tagsCount}</strong>
                        </div>
                      </div>

                      {/* Owner & Last update footer */}
                      <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                        <div className="flex items-center gap-2 truncate">
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-semibold border ${avatarStyle.bg} ${avatarStyle.text} ${avatarStyle.border}`}
                          >
                            {initials}
                          </div>
                          <span className="truncate text-slate-300 max-w-[100px]">{ownerName}</span>
                        </div>
                        <span className="text-[11px] text-slate-400 shrink-0">{dateInfo.date}</span>
                      </div>

                      {/* Action buttons */}
                      {canManage && (
                        <div className="mt-3 pt-3 border-t border-slate-800/60 flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setMembersProject(project)}
                            className="h-8 w-8 text-slate-400 hover:text-white"
                            title="Quản lý thành viên"
                            aria-label={`Quản lý thành viên ${project.name}`}
                          >
                            <UserCog size={14} />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => openEditModal(project)}
                            className="h-8 w-8 text-slate-400 hover:text-white"
                            title="Sửa dự án"
                          >
                            <Pencil size={14} />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeletingProject(project)}
                            className="h-8 w-8 text-rose-400 hover:text-rose-300 hover:bg-rose-950/40"
                            title="Xóa dự án"
                          >
                            <Trash2 size={14} />
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
            </div>

            {/* Pagination for Grid View */}
            {filteredProjects.length > 0 && (
              <div className="rounded-2xl border border-slate-800/80 bg-[#0b1324] px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
                <div>
                  Showing{' '}
                  <span className="text-slate-200 font-semibold">
                    {(safePage - 1) * pageSize + 1} - {Math.min(safePage * pageSize, filteredProjects.length)}
                  </span>{' '}
                  of <span className="text-slate-200 font-semibold">{filteredProjects.length}</span> projects
                </div>

                <div className="flex items-center gap-4">
                  <Pagination className="mx-0 w-auto">
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious disabled={safePage <= 1} onClick={() => setPage(safePage - 1)} />
                      </PaginationItem>
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                        <PaginationItem key={num}>
                          <PaginationLink isActive={num === safePage} onClick={() => setPage(num)}>
                            {num}
                          </PaginationLink>
                        </PaginationItem>
                      ))}
                      <PaginationItem>
                        <PaginationNext disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)} />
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
                        <SelectValue placeholder="20 / page" />
                      </SelectTrigger>
                      <SelectContent align="end">
                        <SelectItem value="10">10 / page</SelectItem>
                        <SelectItem value="20">20 / page</SelectItem>
                        <SelectItem value="50">50 / page</SelectItem>
                        <SelectItem value="100">100 / page</SelectItem>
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
            <DialogTitle>{editingProject ? 'Chỉnh sửa dự án' : 'Tạo dự án mới'}</DialogTitle>
            <DialogDescription>Nhập thông tin hệ thống giám sát và điều khiển công nghiệp.</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">Tên dự án *</label>
                <Input
                  required
                  minLength={1}
                  maxLength={150}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="VD: Furnace W1, Boiler System..."
                  className="bg-[#070d18] border-slate-700"
                />
              </div>

              {/* Code */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">Mã dự án (Code)</label>
                <Input
                  maxLength={50}
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="VD: PRJ-001"
                  className="bg-[#070d18] border-slate-700 font-mono"
                />
              </div>
            </div>

            {/* Status */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Trạng thái hoạt động</label>
              <Select
                value={form.status}
                onValueChange={(val) => setForm({ ...form, status: val as ProjectStatusType })}
              >
                <SelectTrigger className="bg-[#070d18] border-slate-700">
                  <SelectValue placeholder="Chọn trạng thái" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ACTIVE">Active (Đang hoạt động bình thường)</SelectItem>
                  <SelectItem value="WARNING">Warning (Cảnh báo thông số)</SelectItem>
                  <SelectItem value="OFFLINE">Offline (Mất kết nối gateway/thiết bị)</SelectItem>
                  <SelectItem value="ARCHIVED">Archived (Đã lưu trữ)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Thumbnail Selector */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-300">Hình ảnh thiết bị công nghiệp</label>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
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
                  className={`relative flex aspect-square cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-dashed transition-all ${
                    isDraggingImage
                      ? 'border-blue-400 bg-blue-500/15'
                      : pendingImage
                        ? 'border-blue-500 ring-2 ring-blue-500/30'
                        : 'border-slate-600 bg-slate-900/60 hover:border-blue-500 hover:bg-blue-500/10'
                  }`}
                  title="Bấm hoặc kéo ảnh vào để tải lên"
                  aria-label="Bấm hoặc kéo ảnh vào để tải lên"
                >
                  {imagePreviewUrl || form.thumbnailUrl.startsWith('/uploads/') ? (
                    <>
                      <img
                        src={imagePreviewUrl || resolveApiAssetUrl(form.thumbnailUrl)}
                        alt="Ảnh thiết bị đã chọn"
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
                    className={`relative rounded-xl overflow-hidden aspect-square border-2 transition-all group cursor-pointer ${
                      form.thumbnailUrl === preset.thumb
                        ? 'border-blue-500 ring-2 ring-blue-500/30 scale-105'
                        : 'border-slate-800 hover:border-slate-600 opacity-70 hover:opacity-100'
                    }`}
                    title={preset.name}
                  >
                    <img src={preset.thumb} alt={preset.name} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500">
                Bấm dấu cộng hoặc kéo ảnh vào. JPEG, PNG, WebP tối đa 5 MB; ảnh chỉ được tải lên khi bạn bấm Lưu.
              </p>
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Mô tả hệ thống</label>
              <Textarea
                maxLength={1000}
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Mô tả chức năng, dây chuyền sản xuất hoặc khu vực lắp đặt..."
                className="resize-none"
              />
            </div>

            {error && (
              <p role="alert" className="text-xs text-rose-400">
                {error}
              </p>
            )}

            <DialogFooter className="gap-2 sm:gap-0">
              <Button type="button" variant="outline" onClick={closeProjectModal} disabled={saving}>
                Hủy bỏ
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Đang lưu...' : editingProject ? 'Cập nhật' : 'Tạo dự án'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Project Members Dialog */}
      {membersProject && (
        <ProjectMembersModal
          project={membersProject}
          onClose={() => setMembersProject(null)}
          onMemberCountChange={handleMemberCountChange}
        />
      )}

      {/* Delete Confirmation Alert Dialog (shadcn UI) */}
      <AlertDialog open={Boolean(deletingProject)} onOpenChange={(open) => !open && setDeletingProject(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xác nhận xóa dự án?</AlertDialogTitle>
            <AlertDialogDescription>
              Hành động này sẽ xóa vĩnh viễn dự án <strong className="text-white">{deletingProject?.name}</strong>{' '}
              {deletingProject?.code && `(${deletingProject.code})`} cùng toàn bộ màn hình và cấu hình liên quan. Thao
              tác này không thể hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Hủy bỏ</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void confirmDelete()
              }}
              disabled={isDeleting}
              className="bg-rose-600 hover:bg-rose-500 text-white"
            >
              {isDeleting ? 'Đang xóa...' : 'Xóa vĩnh viễn'}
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

  // ARCHIVED or fallback
  return (
    <Badge variant="archived">
      <span className="w-1.5 h-1.5 rounded-full bg-[#94a3b8]" />
      <span>Archived</span>
    </Badge>
  )
}
