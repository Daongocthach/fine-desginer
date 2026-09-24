import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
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
        <div className="space-y-1.5">
          <Label required>{t('projects.createModal.nameLabel')}</Label>
          <Input required maxLength={150} value={name} onChange={(event) => setName(event.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>{t('projects.createModal.descriptionLabel')}</Label>
          <Textarea
            rows={4}
            maxLength={1000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="resize-none"
          />
        </div>
        <div className="flex justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
          <Button asChild variant="outline">
            <Link to="/projects">
              <ArrowLeft size={16} /> {t('common.back')}
            </Link>
          </Button>
          <Button disabled={saving}>
            {saving ? t('projects.createModal.saving') : t('projects.createModal.createBtn')}
          </Button>
        </div>
      </form>
    </DashboardLayout>
  )
}
