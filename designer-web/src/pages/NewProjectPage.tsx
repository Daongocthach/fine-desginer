import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../features/auth/use-auth'
import { useProjectMutations } from '../features/projects/use-projects'
import DashboardLayout from '../layouts/DashboardLayout'

export default function NewProjectPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { create } = useProjectMutations()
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
      const project = await create.mutateAsync({ name, description })
      if (project.defaultScreenId) {
        navigate(`/designer/${project.defaultScreenId}`, { replace: true })
      } else {
        navigate(`/projects/${project.id}`, { replace: true })
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : t('projects.createModal.saveError'))
      setSaving(false)
    }
  }

  return (
    <DashboardLayout title={t('projects.createModal.title')} breadcrumb="Projects > New">
      <form
        onSubmit={submit}
        className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#0b1424]"
      >
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-800/50 dark:bg-rose-950/50 dark:text-rose-400"
          >
            {error}
          </p>
        )}
        <label className="block space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
          <span>{t('projects.createModal.nameLabel')}</span>
          <input
            required
            maxLength={150}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none transition focus:border-blue-500 dark:border-slate-800 dark:bg-[#070d18] dark:text-slate-200"
          />
        </label>
        <label className="block space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
          <span>{t('projects.createModal.descriptionLabel')}</span>
          <textarea
            rows={5}
            maxLength={1000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none transition focus:border-blue-500 dark:border-slate-800 dark:bg-[#070d18] dark:text-slate-200"
          />
        </label>
        <div className="flex justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
          <Link
            to="/projects"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-700/80 dark:hover:text-white"
          >
            <ArrowLeft size={16} /> {t('common.back')}
          </Link>
          <button
            disabled={saving}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold !text-white transition hover:bg-primary/90 disabled:opacity-50"
          >
            {saving ? t('projects.createModal.saving') : t('projects.createModal.createBtn')}
          </button>
        </div>
      </form>
    </DashboardLayout>
  )
}
