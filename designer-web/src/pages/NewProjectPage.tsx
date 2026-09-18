import { useState, type FormEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { projectsApi } from '../api/projects.api'
import { useAuth } from '../features/auth/use-auth'
import DashboardLayout from '../layouts/DashboardLayout'

export default function NewProjectPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  if (user?.role !== 'ADMIN' && user?.role !== 'ENGINEER') return <Navigate to="/projects" replace />

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const project = await projectsApi.create({ name, description })
      navigate(`/projects/${project.id}`, { replace: true })
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể tạo dự án.')
      setSaving(false)
    }
  }

  return (
    <DashboardLayout title="Tạo dự án" breadcrumb="Projects > New">
      <form
        onSubmit={submit}
        className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-slate-800 bg-[#0b1424] p-6"
      >
        {error && (
          <p role="alert" className="rounded-lg border border-rose-800/50 bg-rose-950/50 p-3 text-sm text-rose-400">
            {error}
          </p>
        )}
        <label className="block space-y-1.5 text-sm text-slate-300">
          <span>Tên dự án</span>
          <input
            required
            maxLength={150}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="w-full rounded-lg border border-slate-800 bg-[#070d18] px-3 py-2 text-slate-200 outline-none focus:border-blue-500"
          />
        </label>
        <label className="block space-y-1.5 text-sm text-slate-300">
          <span>Mô tả</span>
          <textarea
            rows={5}
            maxLength={1000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="w-full rounded-lg border border-slate-800 bg-[#070d18] px-3 py-2 text-slate-200 outline-none focus:border-blue-500"
          />
        </label>
        <div className="flex justify-between border-t border-slate-800 pt-4">
          <Link
            to="/projects"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300"
          >
            <ArrowLeft size={16} /> Quay lại
          </Link>
          <button
            disabled={saving}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {saving ? 'Đang tạo...' : 'Tạo dự án'}
          </button>
        </div>
      </form>
    </DashboardLayout>
  )
}
