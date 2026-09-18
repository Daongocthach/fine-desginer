import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Folder, Pencil, Plus, Search, Trash2, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { projectsApi } from '../api/projects.api'
import { useAuth } from '../features/auth/use-auth'
import type { Project, ProjectPayload } from '../features/projects/project.types'
import DashboardLayout from '../layouts/DashboardLayout'

const emptyForm: ProjectPayload = { name: '', description: '' }

export default function ProjectsPage() {
  const { user } = useAuth()
  const [projects, setProjects] = useState<Project[]>([])
  const [query, setQuery] = useState('')
  const [form, setForm] = useState<ProjectPayload>(emptyForm)
  const [editing, setEditing] = useState<Project | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const canCreate = user?.role === 'ADMIN' || user?.role === 'ENGINEER'

  useEffect(() => {
    projectsApi
      .list()
      .then(setProjects)
      .catch((requestError) => setError(requestError instanceof Error ? requestError.message : 'Không thể tải dự án.'))
      .finally(() => setLoading(false))
  }, [])

  const visibleProjects = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    return normalized
      ? projects.filter((project) => `${project.name} ${project.description ?? ''}`.toLowerCase().includes(normalized))
      : projects
  }, [projects, query])

  function openCreate() {
    setEditing(null)
    setForm(emptyForm)
    setShowForm(true)
    setError('')
  }

  function openEdit(project: Project) {
    setEditing(project)
    setForm({ name: project.name, description: project.description ?? '' })
    setShowForm(true)
    setError('')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (editing) {
        const updated = await projectsApi.update(editing.id, form)
        setProjects((items) => items.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)))
      } else {
        const created = await projectsApi.create(form)
        setProjects((items) => [created, ...items])
      }
      setShowForm(false)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể lưu dự án.')
    } finally {
      setSaving(false)
    }
  }

  async function remove(project: Project) {
    if (!window.confirm(`Xóa dự án “${project.name}”? Toàn bộ dữ liệu trực thuộc cũng sẽ bị xóa.`)) return
    setError('')
    try {
      await projectsApi.remove(project.id)
      setProjects((items) => items.filter((item) => item.id !== project.id))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể xóa dự án.')
    }
  }

  const action = canCreate ? (
    <button onClick={openCreate} className={primaryButton}>
      <Plus size={17} /> Tạo dự án
    </button>
  ) : undefined
  return (
    <DashboardLayout title="Dự án" breadcrumb="Overview > Projects" action={action}>
      <div className="space-y-5">
        {error && (
          <p role="alert" className="rounded-lg border border-rose-800/50 bg-rose-950/50 p-3 text-sm text-rose-400">
            {error}
          </p>
        )}
        <div className="relative max-w-md">
          <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm dự án"
            className={`${inputClass} pl-10`}
          />
        </div>
        {loading ? (
          <p className="text-sm text-slate-400">Đang tải...</p>
        ) : visibleProjects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 p-10 text-center text-slate-400">
            <Folder className="mx-auto mb-3" />
            <p>Chưa có dự án phù hợp.</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleProjects.map((project) => {
              const canManage = user?.role === 'ADMIN' || project.ownerId === user?.id
              return (
                <article
                  key={project.id}
                  className="rounded-2xl border border-slate-800 bg-[#0b1424] p-5 transition hover:border-slate-700"
                >
                  <div className="flex items-start justify-between gap-3">
                    <Link to={`/projects/${project.id}`} className="min-w-0">
                      <h2 className="truncate text-lg font-semibold text-white hover:text-blue-400">{project.name}</h2>
                      <p className="mt-1 line-clamp-2 min-h-10 text-sm text-slate-400">
                        {project.description || 'Không có mô tả.'}
                      </p>
                    </Link>
                    <span className="rounded-full border border-emerald-800/50 bg-emerald-950/40 px-2 py-1 text-[11px] text-emerald-400">
                      {project.status}
                    </span>
                  </div>
                  <div className="mt-5 grid grid-cols-3 gap-2 text-center text-xs text-slate-500">
                    <Metric value={project._count?.screens ?? 0} label="Màn hình" />
                    <Metric value={project._count?.gateways ?? 0} label="Gateway" />
                    <Metric value={project._count?.members ?? 0} label="Thành viên" />
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-4">
                    <span className="flex min-w-0 items-center gap-1.5 truncate text-xs text-slate-500">
                      <Users size={14} />
                      {project.owner?.displayName || project.owner?.email || 'Chủ dự án'}
                    </span>
                    {canManage && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => openEdit(project)}
                          aria-label={`Sửa ${project.name}`}
                          className={iconButton}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          onClick={() => void remove(project)}
                          aria-label={`Xóa ${project.name}`}
                          className={`${iconButton} text-rose-400`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={submit}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-700 bg-[#0d1627] p-6"
          >
            <div>
              <h2 className="text-lg font-semibold text-white">{editing ? 'Cập nhật dự án' : 'Tạo dự án'}</h2>
              <p className="mt-1 text-sm text-slate-400">Chỉ nhập các thông tin được lưu trong hệ thống.</p>
            </div>
            <label className={labelClass}>
              <span>Tên dự án</span>
              <input
                required
                minLength={1}
                maxLength={150}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              <span>Mô tả</span>
              <textarea
                maxLength={1000}
                rows={4}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                className={inputClass}
              />
            </label>
            <div className="flex justify-end gap-3 border-t border-slate-800 pt-4">
              <button type="button" onClick={() => setShowForm(false)} className={secondaryButton}>
                Hủy
              </button>
              <button disabled={saving} className={primaryButton}>
                {saving ? 'Đang lưu...' : 'Lưu'}
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardLayout>
  )
}

const inputClass =
  'w-full rounded-lg border border-slate-800 bg-[#070d18] px-3 py-2 text-sm text-slate-200 outline-none focus:border-blue-500'
const labelClass = 'block space-y-1.5 text-sm font-medium text-slate-300'
const primaryButton =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50'
const secondaryButton = 'rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800'
const iconButton = 'rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800'
function Metric({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-lg bg-[#070d18] p-2">
      <strong className="block text-sm text-slate-200">{value}</strong>
      {label}
    </div>
  )
}
