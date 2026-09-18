import { useCallback, useEffect, useMemo, useState, useRef, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Plus,
  Search,
  Folder,
  Clock,
  List,
  LayoutGrid,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Pencil,
  Trash2,
  ExternalLink,
  Eye,
  X,
  Layers,
  Tag,
  UserCog,
} from 'lucide-react'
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

  // Pagination
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  // Modal create/edit
  const [showModal, setShowModal] = useState(false)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [membersProject, setMembersProject] = useState<Project | null>(null)
  const [form, setForm] = useState<FormState>(defaultForm)

  // Active dropdown action menu for a project
  const [openActionId, setOpenActionId] = useState<string | null>(null)
  const actionMenuRef = useRef<HTMLDivElement>(null)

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

  // Close actions dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (actionMenuRef.current && !actionMenuRef.current.contains(event.target as Node)) {
        setOpenActionId(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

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
    setShowModal(true)
    setOpenActionId(null)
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
      if (editingProject) {
        const updated = await projectsApi.update(editingProject.id, payload)
        setProjects((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
      } else {
        const created = await projectsApi.create(payload)
        setProjects((prev) => [created, ...prev])
      }

      setShowModal(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu dự án.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(project: Project) {
    if (!window.confirm(`Xác nhận xóa dự án "${project.name}" (${project.code || project.id})?`)) return
    setOpenActionId(null)
    try {
      await projectsApi.remove(project.id)
      setProjects((prev) => prev.filter((item) => item.id !== project.id))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể xóa dự án.')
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
    <button
      type="button"
      onClick={openCreateModal}
      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1b5bd8] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all active:scale-95"
    >
      <Plus size={18} className="stroke-[2.5]" />
      <span>New Project</span>
    </button>
  ) : null

  return (
    <DashboardLayout
      title="Projects"
      subtitle="Manage your industrial HMI projects. Create, edit and organize all projects in one place."
      breadcrumb="Overview > Projects"
      action={newProjectButton}
    >
      <div className="space-y-6">
        {/* Error notification banner */}
        {error && (
          <div
            role="alert"
            className="flex items-center justify-between rounded-xl border border-rose-800/60 bg-rose-950/40 p-3.5 text-sm text-rose-300"
          >
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} className="p-1 hover:text-white rounded text-rose-400">
              <X size={16} />
            </button>
          </div>
        )}

        {/* 1. TOP METRIC STATUS CARDS */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {/* Card 1: Total Projects */}
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`p-4 rounded-2xl border text-left transition flex items-center gap-3.5 ${
              statusFilter === 'ALL'
                ? 'bg-[#0e1b33] border-blue-600/60 shadow-sm shadow-blue-500/10 ring-1 ring-blue-500/30'
                : 'bg-[#0b1324] border-slate-800/80 hover:border-slate-700/80'
            }`}
          >
            <div className="w-11 h-11 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
              <Folder size={20} className="fill-blue-500/20" />
            </div>
            <div className="min-w-0">
              <div className="text-2xl font-bold text-white tracking-tight leading-none">{metrics.total}</div>
              <div className="text-xs text-slate-400 font-medium mt-1 truncate">Total Projects</div>
            </div>
          </button>

          {/* Card 2: Active */}
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'ACTIVE' ? 'ALL' : 'ACTIVE')}
            className={`p-4 rounded-2xl border text-left transition flex items-center gap-3.5 ${
              statusFilter === 'ACTIVE'
                ? 'bg-[#092218] border-emerald-600/60 shadow-sm shadow-emerald-500/10 ring-1 ring-emerald-500/30'
                : 'bg-[#0b1324] border-slate-800/80 hover:border-slate-700/80'
            }`}
          >
            <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <span className="w-3 h-3 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
            </div>
            <div className="min-w-0">
              <div className="text-2xl font-bold text-white tracking-tight leading-none">{metrics.active}</div>
              <div className="text-xs text-slate-400 font-medium mt-1 truncate">Active</div>
            </div>
          </button>

          {/* Card 3: Warning */}
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'WARNING' ? 'ALL' : 'WARNING')}
            className={`p-4 rounded-2xl border text-left transition flex items-center gap-3.5 ${
              statusFilter === 'WARNING'
                ? 'bg-[#261b07] border-amber-600/60 shadow-sm shadow-amber-500/10 ring-1 ring-amber-500/30'
                : 'bg-[#0b1324] border-slate-800/80 hover:border-slate-700/80'
            }`}
          >
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
              <span className="w-3 h-3 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]" />
            </div>
            <div className="min-w-0">
              <div className="text-2xl font-bold text-white tracking-tight leading-none">{metrics.warning}</div>
              <div className="text-xs text-slate-400 font-medium mt-1 truncate">Warning</div>
            </div>
          </button>

          {/* Card 4: Offline */}
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'OFFLINE' ? 'ALL' : 'OFFLINE')}
            className={`p-4 rounded-2xl border text-left transition flex items-center gap-3.5 ${
              statusFilter === 'OFFLINE'
                ? 'bg-[#290d13] border-rose-600/60 shadow-sm shadow-rose-500/10 ring-1 ring-rose-500/30'
                : 'bg-[#0b1324] border-slate-800/80 hover:border-slate-700/80'
            }`}
          >
            <div className="w-11 h-11 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
              <span className="w-3 h-3 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.8)]" />
            </div>
            <div className="min-w-0">
              <div className="text-2xl font-bold text-white tracking-tight leading-none">{metrics.offline}</div>
              <div className="text-xs text-slate-400 font-medium mt-1 truncate">Offline</div>
            </div>
          </button>

          {/* Card 5: Archived */}
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'ARCHIVED' ? 'ALL' : 'ARCHIVED')}
            className={`p-4 rounded-2xl border text-left transition flex items-center gap-3.5 ${
              statusFilter === 'ARCHIVED'
                ? 'bg-[#151c2c] border-slate-600/60 shadow-sm shadow-slate-500/10 ring-1 ring-slate-500/30'
                : 'bg-[#0b1324] border-slate-800/80 hover:border-slate-700/80'
            }`}
          >
            <div className="w-11 h-11 rounded-xl bg-slate-800/80 border border-slate-700/60 text-slate-300 flex items-center justify-center shrink-0">
              <Clock size={19} />
            </div>
            <div className="min-w-0">
              <div className="text-2xl font-bold text-white tracking-tight leading-none">{metrics.archived}</div>
              <div className="text-xs text-slate-400 font-medium mt-1 truncate">Archived</div>
            </div>
          </button>
        </div>

        {/* 2. FILTER, SEARCH & VIEW CONTROLS */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1 max-w-sm">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search projects..."
              className="w-full bg-[#0b1324] border border-slate-800 hover:border-slate-700 focus:border-blue-500 rounded-xl pl-10 pr-9 py-2 text-sm text-slate-200 placeholder-slate-400 outline-none transition"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Right Filters & View Toggles */}
          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Status Select */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="bg-[#0b1324] border border-slate-800 hover:border-slate-700 focus:border-blue-500 rounded-xl px-3.5 py-2 text-sm text-slate-300 outline-none transition cursor-pointer"
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="WARNING">Warning</option>
              <option value="OFFLINE">Offline</option>
              <option value="ARCHIVED">Archived</option>
            </select>

            {/* Sort Select */}
            <select
              value={`${sortField}-${sortOrder}`}
              onChange={(e) => {
                const [field, order] = e.target.value.split('-') as [SortField, SortOrder]
                setSortField(field)
                setSortOrder(order)
              }}
              className="bg-[#0b1324] border border-slate-800 hover:border-slate-700 focus:border-blue-500 rounded-xl px-3.5 py-2 text-sm text-slate-300 outline-none transition cursor-pointer"
            >
              <option value="updatedAt-desc">Sort by: Last updated</option>
              <option value="updatedAt-asc">Sort by: Oldest updated</option>
              <option value="name-asc">Sort by: Name (A-Z)</option>
              <option value="name-desc">Sort by: Name (Z-A)</option>
              <option value="screens-desc">Sort by: Screens (High-Low)</option>
              <option value="tags-desc">Sort by: Tags (High-Low)</option>
            </select>

            {/* View Mode Toggle: Table or Grid */}
            <div className="flex items-center bg-[#0b1324] border border-slate-800 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Table View"
                title="Table View"
                className={`p-1.5 rounded-lg transition-colors ${
                  viewMode === 'table'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <List size={17} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid View"
                title="Grid View"
                className={`p-1.5 rounded-lg transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <LayoutGrid size={17} />
              </button>
            </div>
          </div>
        </div>

        {/* 3. CONTENT AREA: TABLE VIEW OR GRID VIEW */}
        {loading ? (
          <div className="rounded-2xl border border-slate-800/80 bg-[#0b1324] p-16 text-center text-slate-400">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-3" />
            <p className="text-sm font-medium">Đang tải danh sách dự án...</p>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0b1324]/50 p-16 text-center text-slate-400">
            <Folder size={40} className="mx-auto mb-3.5 text-slate-600" />
            <h3 className="text-base font-semibold text-slate-300">Không tìm thấy dự án phù hợp</h3>
            <p className="mt-1 text-xs text-slate-400 max-w-sm mx-auto">
              Thử thay đổi từ khóa tìm kiếm hoặc bỏ chọn các bộ lọc trạng thái để xem dự án.
            </p>
            {canCreate && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <Plus size={15} /> Tạo dự án mới
              </button>
            )}
          </div>
        ) : viewMode === 'table' ? (
          /* TABLE VIEW */
          <div className="rounded-2xl border border-slate-800/80 bg-[#0b1324] overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800/90 bg-[#09101d]/60 text-[11px] font-semibold text-slate-400 uppercase tracking-wider select-none">
                    <th className="py-3.5 px-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => handleSort('name')}
                        className="inline-flex items-center gap-1.5 hover:text-slate-200 transition"
                      >
                        <span>Name</span>
                        <ArrowUpDown size={12} />
                      </button>
                    </th>
                    <th className="py-3.5 px-4 font-semibold">Description</th>
                    <th className="py-3.5 px-4 font-semibold">Status</th>
                    <th className="py-3.5 px-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => handleSort('screens')}
                        className="inline-flex items-center gap-1.5 hover:text-slate-200 transition"
                      >
                        <span>Screens</span>
                      </button>
                    </th>
                    <th className="py-3.5 px-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => handleSort('tags')}
                        className="inline-flex items-center gap-1.5 hover:text-slate-200 transition"
                      >
                        <span>Tags</span>
                      </button>
                    </th>
                    <th className="py-3.5 px-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => handleSort('updatedAt')}
                        className="inline-flex items-center gap-1.5 hover:text-slate-200 transition"
                      >
                        <span>Last Updated</span>
                        <ArrowUpDown size={12} />
                      </button>
                    </th>
                    <th className="py-3.5 px-4 font-semibold">Owner</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-xs">
                  {paginatedProjects.map((project) => {
                    const dateInfo = formatProjectDate(project.updatedAt || project.createdAt)
                    const ownerName = project.owner?.displayName || project.owner?.email || 'Không xác định'
                    const initials = getOwnerInitials(ownerName)
                    const avatarStyle = getAvatarColor(initials)
                    const canManage =
                      user?.role === 'ADMIN' || project.ownerId === user?.id || project.accessPermission === 'ADMIN'

                    return (
                      <tr key={project.id} className="hover:bg-slate-800/25 transition-colors group">
                        {/* Name & Thumbnail */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3.5 min-w-[200px]">
                            <ProjectThumbnail
                              src={project.thumbnailUrl}
                              alt={project.name}
                              presetName={project.name}
                              className="w-12 h-12 rounded-xl"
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
                        </td>

                        {/* Description */}
                        <td className="py-3 px-4">
                          <div
                            className="text-xs text-slate-400 max-w-[220px] line-clamp-2 leading-relaxed"
                            title={project.description || ''}
                          >
                            {project.description || 'Không có mô tả.'}
                          </div>
                        </td>

                        {/* Status */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <StatusBadge status={project.status} />
                        </td>

                        {/* Screens */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="text-xs font-semibold text-slate-300">{project._count?.screens ?? 0}</span>
                        </td>

                        {/* Tags */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="text-xs font-semibold text-slate-300">{project.tagsCount}</span>
                        </td>

                        {/* Last Updated */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div>
                            <div className="text-xs text-slate-300 font-medium">{dateInfo.date}</div>
                            <div className="text-[11px] text-slate-400 mt-0.5">{dateInfo.time}</div>
                          </div>
                        </td>

                        {/* Owner */}
                        <td className="py-3 px-4 whitespace-nowrap">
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
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-4 text-right whitespace-nowrap relative">
                          <div className="inline-block">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                setOpenActionId(openActionId === project.id ? null : project.id)
                              }}
                              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800/70 rounded-lg transition-colors"
                              aria-label="Actions"
                            >
                              <MoreHorizontal size={17} />
                            </button>

                            {/* Dropdown Menu */}
                            {openActionId === project.id && (
                              <div
                                ref={actionMenuRef}
                                className="absolute right-4 top-12 z-50 w-44 rounded-xl border border-slate-800 bg-[#0d1627] p-1.5 shadow-2xl text-left text-xs"
                              >
                                <Link
                                  to={`/projects/${project.id}`}
                                  className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/60"
                                >
                                  <Eye size={14} />
                                  <span>Xem chi tiết</span>
                                </Link>

                                {project._count?.screens && project._count.screens > 0 ? (
                                  <Link
                                    to={`/designer/${project.id}-screen-1`}
                                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/60"
                                  >
                                    <ExternalLink size={14} />
                                    <span>Mở Designer</span>
                                  </Link>
                                ) : null}

                                {canManage && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setMembersProject(project)
                                        setOpenActionId(null)
                                      }}
                                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/60 text-left"
                                    >
                                      <UserCog size={14} />
                                      <span>Quản lý thành viên</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(project)}
                                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/60 text-left"
                                    >
                                      <Pencil size={14} />
                                      <span>Chỉnh sửa</span>
                                    </button>
                                    <div className="my-1 border-t border-slate-800" />
                                    <button
                                      type="button"
                                      onClick={() => void handleDelete(project)}
                                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 text-left"
                                    >
                                      <Trash2 size={14} />
                                      <span>Xóa dự án</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* GRID VIEW */
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {paginatedProjects.map((project) => {
              const dateInfo = formatProjectDate(project.updatedAt || project.createdAt)
              const ownerName = project.owner?.displayName || project.owner?.email || 'Không xác định'
              const initials = getOwnerInitials(ownerName)
              const avatarStyle = getAvatarColor(initials)
              const canManage =
                user?.role === 'ADMIN' || project.ownerId === user?.id || project.accessPermission === 'ADMIN'

              return (
                <article
                  key={project.id}
                  className="rounded-2xl border border-slate-800/80 bg-[#0b1324] overflow-hidden hover:border-slate-700 transition-all flex flex-col group shadow-sm"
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
                  <div className="p-4 flex-1 flex flex-col justify-between">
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
                        <button
                          type="button"
                          onClick={() => setMembersProject(project)}
                          className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800/60 rounded-lg transition"
                          title="Quản lý thành viên"
                          aria-label={`Quản lý thành viên ${project.name}`}
                        >
                          <UserCog size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(project)}
                          className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800/60 rounded-lg transition"
                          title="Sửa dự án"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(project)}
                          className="p-1.5 text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 rounded-lg transition"
                          title="Xóa dự án"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {/* 4. PAGINATION FOOTER */}
        {filteredProjects.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 text-xs text-slate-400">
            {/* Showing Range */}
            <div>
              Showing{' '}
              <span className="text-slate-200 font-semibold">
                {(safePage - 1) * pageSize + 1} - {Math.min(safePage * pageSize, filteredProjects.length)}
              </span>{' '}
              of <span className="text-slate-200 font-semibold">{filteredProjects.length}</span> projects
            </div>

            {/* Controls */}
            <div className="flex items-center gap-3">
              {/* Page Buttons */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage(safePage - 1)}
                  className="p-1.5 rounded-lg border border-slate-800 bg-[#0b1324] text-slate-400 hover:text-white hover:border-slate-700 disabled:opacity-30 disabled:pointer-events-none transition"
                  aria-label="Previous Page"
                >
                  <ChevronLeft size={16} />
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setPage(num)}
                    className={`w-8 h-8 rounded-lg text-xs font-semibold transition ${
                      num === safePage
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'border border-slate-800 bg-[#0b1324] text-slate-400 hover:text-white hover:border-slate-700'
                    }`}
                  >
                    {num}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage(safePage + 1)}
                  className="p-1.5 rounded-lg border border-slate-800 bg-[#0b1324] text-slate-400 hover:text-white hover:border-slate-700 disabled:opacity-30 disabled:pointer-events-none transition"
                  aria-label="Next Page"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              {/* Rows Per Page Dropdown */}
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value))
                  setPage(1)
                }}
                className="bg-[#0b1324] border border-slate-800 hover:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 outline-none transition cursor-pointer"
              >
                <option value={8}>8 / page</option>
                <option value={10}>10 / page</option>
                <option value={20}>20 / page</option>
                <option value={50}>50 / page</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* 5. CREATE / EDIT PROJECT MODAL */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-xl rounded-2xl border border-slate-700/80 bg-[#0d1627] p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">
                  {editingProject ? 'Chỉnh sửa dự án' : 'Tạo dự án mới'}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Nhập thông tin hệ thống giám sát và điều khiển công nghiệp.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800/60"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Name */}
                <label className="block space-y-1 text-xs font-semibold text-slate-300">
                  <span>Tên dự án *</span>
                  <input
                    required
                    minLength={1}
                    maxLength={150}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="VD: Furnace W1, Boiler System..."
                    className="w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-2 text-sm text-slate-200 outline-none focus:border-blue-500"
                  />
                </label>

                {/* Code */}
                <label className="block space-y-1 text-xs font-semibold text-slate-300">
                  <span>Mã dự án (Code)</span>
                  <input
                    maxLength={50}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="VD: PRJ-001"
                    className="w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-2 text-sm font-mono text-slate-200 outline-none focus:border-blue-500"
                  />
                </label>
              </div>

              {/* Status */}
              <label className="block space-y-1 text-xs font-semibold text-slate-300">
                <span>Trạng thái hoạt động</span>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatusType })}
                  className="w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-2 text-sm text-slate-200 outline-none focus:border-blue-500"
                >
                  <option value="ACTIVE">Active (Đang hoạt động bình thường)</option>
                  <option value="WARNING">Warning (Cảnh báo thông số)</option>
                  <option value="OFFLINE">Offline (Mất kết nối gateway/thiết bị)</option>
                  <option value="ARCHIVED">Archived (Đã lưu trữ)</option>
                </select>
              </label>

              {/* Thumbnail Selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">Hình ảnh thiết bị công nghiệp</label>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {INDUSTRIAL_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setForm({ ...form, thumbnailUrl: preset.thumb })}
                      className={`relative rounded-xl overflow-hidden aspect-square border-2 transition-all group ${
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
              </div>

              {/* Description */}
              <label className="block space-y-1 text-xs font-semibold text-slate-300">
                <span>Mô tả hệ thống</span>
                <textarea
                  maxLength={1000}
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Mô tả chức năng, dây chuyền sản xuất hoặc khu vực lắp đặt..."
                  className="w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-2 text-sm text-slate-200 outline-none focus:border-blue-500 resize-none"
                />
              </label>

              <div className="flex justify-end gap-3 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition"
                >
                  {saving ? 'Đang lưu...' : editingProject ? 'Cập nhật' : 'Tạo dự án'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {membersProject && (
        <ProjectMembersModal
          project={membersProject}
          onClose={() => setMembersProject(null)}
          onMemberCountChange={handleMemberCountChange}
        />
      )}
    </DashboardLayout>
  )
}

/**
 * Renders status pill badge matching the design
 */
function StatusBadge({ status }: { status?: string }) {
  const st = (status || '').toUpperCase()

  if (st === 'ACTIVE') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#06291e] text-[#10b981] border border-[#10b981]/30">
        <span className="w-1.5 h-1.5 rounded-full bg-[#10b981]" />
        <span>Active</span>
      </span>
    )
  }

  if (st === 'WARNING') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#2c2006] text-[#f59e0b] border border-[#f59e0b]/30">
        <span className="w-1.5 h-1.5 rounded-full bg-[#f59e0b]" />
        <span>Warning</span>
      </span>
    )
  }

  if (st === 'OFFLINE') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#2f1115] text-[#f43f5e] border border-[#f43f5e]/30">
        <span className="w-1.5 h-1.5 rounded-full bg-[#f43f5e]" />
        <span>Offline</span>
      </span>
    )
  }

  // ARCHIVED or fallback
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#1c2433] text-[#94a3b8] border border-[#94a3b8]/30">
      <span className="w-1.5 h-1.5 rounded-full bg-[#94a3b8]" />
      <span>Archived</span>
    </span>
  )
}
