import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft, MonitorPlay, Network, Users } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { projectsApi } from '../api/projects.api'
import type { Project } from '../features/projects/project.types'
import DashboardLayout from '../layouts/DashboardLayout'

export default function ProjectDetailPage() {
  const { projectId } = useParams()
  const [project, setProject] = useState<Project | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!projectId) return
    projectsApi
      .get(projectId)
      .then(setProject)
      .catch((requestError) => setError(requestError instanceof Error ? requestError.message : 'Không thể tải dự án.'))
  }, [projectId])
  return (
    <DashboardLayout title={project?.name || 'Chi tiết dự án'} breadcrumb="Projects > Detail">
      <div className="space-y-5">
        {error && (
          <p role="alert" className="rounded-lg border border-rose-800/50 bg-rose-950/50 p-3 text-sm text-rose-400">
            {error}
          </p>
        )}
        {!project && !error ? (
          <p className="text-sm text-slate-400">Đang tải...</p>
        ) : (
          project && (
            <>
              <Link to="/projects" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white">
                <ArrowLeft size={16} /> Danh sách dự án
              </Link>
              <section className="rounded-2xl border border-slate-800 bg-[#0b1424] p-6">
                <p className="text-slate-300">{project.description || 'Không có mô tả.'}</p>
                <p className="mt-3 text-xs text-slate-500">
                  Chủ dự án: {project.owner?.displayName || project.owner?.email || project.ownerId}
                </p>
              </section>
              <div className="grid gap-4 sm:grid-cols-3">
                <Stat icon={<MonitorPlay />} value={project._count?.screens ?? 0} label="Màn hình" />
                <Stat icon={<Network />} value={project._count?.gateways ?? 0} label="Gateway" />
                <Stat icon={<Users />} value={project._count?.members ?? 0} label="Thành viên" />
              </div>
            </>
          )
        )}
      </div>
    </DashboardLayout>
  )
}

function Stat({ icon, value, label }: { icon: ReactNode; value: number; label: string }) {
  return (
    <article className="rounded-xl border border-slate-800 bg-[#0b1424] p-5 text-slate-400">
      <span className="text-blue-400">{icon}</span>
      <strong className="mt-3 block text-2xl text-white">{value}</strong>
      <span className="text-sm">{label}</span>
    </article>
  )
}
