import { useEffect, useState, type FormEvent } from 'react'
import { Crown, Plus, Trash2, UserRound, Users, X } from 'lucide-react'
import { projectMembersApi } from '../../api/project-members.api'
import type { Project, ProjectMember, ProjectMemberCandidate, ProjectPermission } from './project.types'

interface ProjectMembersModalProps {
  project: Project
  onClose: () => void
  onMemberCountChange: (projectId: string, count: number) => void
}

const permissions: ProjectPermission[] = ['VIEW', 'EDIT', 'ADMIN']

export default function ProjectMembersModal({ project, onClose, onMemberCountChange }: ProjectMembersModalProps) {
  const [members, setMembers] = useState<ProjectMember[]>([])
  const [candidates, setCandidates] = useState<ProjectMemberCandidate[]>([])
  const [selectedUserId, setSelectedUserId] = useState('')
  const [permission, setPermission] = useState<ProjectPermission>('VIEW')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function reload() {
    const [nextMembers, nextCandidates] = await Promise.all([
      projectMembersApi.list(project.id),
      projectMembersApi.candidates(project.id),
    ])
    setMembers(nextMembers)
    setCandidates(nextCandidates)
    setSelectedUserId((current) =>
      nextCandidates.some((candidate) => candidate.id === current) ? current : (nextCandidates[0]?.id ?? ''),
    )
    onMemberCountChange(project.id, nextMembers.length)
  }

  useEffect(() => {
    Promise.all([projectMembersApi.list(project.id), projectMembersApi.candidates(project.id)])
      .then(([nextMembers, nextCandidates]) => {
        setMembers(nextMembers)
        setCandidates(nextCandidates)
        setSelectedUserId(nextCandidates[0]?.id ?? '')
        onMemberCountChange(project.id, nextMembers.length)
      })
      .catch((requestError) =>
        setError(requestError instanceof Error ? requestError.message : 'Không thể tải thành viên dự án.'),
      )
      .finally(() => setLoading(false))
  }, [project.id, onMemberCountChange])

  async function addMember(event: FormEvent) {
    event.preventDefault()
    if (!selectedUserId) return
    setSaving(true)
    setError('')
    try {
      await projectMembersApi.create(project.id, {
        userId: selectedUserId,
        permission,
      })
      await reload()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể thêm thành viên.')
    } finally {
      setSaving(false)
    }
  }

  async function changePermission(member: ProjectMember, nextPermission: ProjectPermission) {
    setError('')
    try {
      const updated = await projectMembersApi.update(project.id, member.id, nextPermission)
      setMembers((items) => items.map((item) => (item.id === updated.id ? updated : item)))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể cập nhật quyền.')
    }
  }

  async function removeMember(member: ProjectMember) {
    if (!window.confirm(`Xóa ${member.user.email} khỏi dự án?`)) return
    setError('')
    try {
      await projectMembersApi.remove(project.id, member.id)
      await reload()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không thể xóa thành viên.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-members-title"
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-700/80 bg-[#0d1627] p-6 shadow-2xl"
      >
        <header className="flex items-start justify-between border-b border-slate-800 pb-4">
          <div>
            <h2 id="project-members-title" className="flex items-center gap-2 text-lg font-bold text-white">
              <Users size={19} /> Thành viên dự án
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {project.name} · {project.code}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X size={18} />
          </button>
        </header>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-rose-800/60 bg-rose-950/40 p-3 text-sm text-rose-300"
          >
            {error}
          </p>
        )}

        <form
          onSubmit={addMember}
          className="mt-5 grid gap-3 rounded-xl border border-slate-800 bg-[#09101d] p-4 sm:grid-cols-[1fr_140px_auto]"
        >
          <select
            aria-label="Người dùng"
            disabled={!candidates.length || saving}
            value={selectedUserId}
            onChange={(event) => setSelectedUserId(event.target.value)}
            className={fieldClass}
          >
            {candidates.length ? (
              candidates.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.displayName || candidate.email} · {candidate.email}
                </option>
              ))
            ) : (
              <option value="">Không còn người dùng để thêm</option>
            )}
          </select>
          <select
            aria-label="Quyền dự án"
            disabled={saving}
            value={permission}
            onChange={(event) => setPermission(event.target.value as ProjectPermission)}
            className={fieldClass}
          >
            {permissions.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <button
            disabled={!selectedUserId || saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-40"
          >
            <Plus size={16} /> Thêm
          </button>
        </form>

        <div className="mt-5 overflow-hidden rounded-xl border border-slate-800">
          {loading ? (
            <p className="p-5 text-sm text-slate-400">Đang tải thành viên...</p>
          ) : (
            <div className="divide-y divide-slate-800">
              {members.map((member) => {
                const isOwner = member.userId === project.ownerId
                return (
                  <div
                    key={member.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="rounded-full bg-blue-950/70 p-2 text-blue-400">
                        <UserRound size={17} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <strong className="truncate text-sm text-white">
                            {member.user.displayName || member.user.email}
                          </strong>
                          {isOwner && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-700/50 bg-amber-950/50 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                              <Crown size={11} /> OWNER
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-slate-500">
                          {member.user.email} · {member.user.role}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Quyền của ${member.user.email}`}
                        disabled={isOwner}
                        value={member.permission}
                        onChange={(event) => void changePermission(member, event.target.value as ProjectPermission)}
                        className={`${fieldClass} w-28 disabled:opacity-60`}
                      >
                        {permissions.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={isOwner}
                        onClick={() => void removeMember(member)}
                        aria-label={`Xóa ${member.user.email}`}
                        className="rounded-lg p-2 text-rose-400 hover:bg-rose-950/40 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <p className="mt-4 text-xs text-slate-500">
          VIEW: chỉ xem · EDIT: chỉnh sửa nội dung · ADMIN: quản lý dự án và thành viên. Owner luôn giữ quyền ADMIN.
        </p>
      </section>
    </div>
  )
}

const fieldClass =
  'w-full rounded-xl border border-slate-700 bg-[#070d18] px-3 py-2 text-sm text-slate-200 outline-none focus:border-blue-500 disabled:opacity-50'
