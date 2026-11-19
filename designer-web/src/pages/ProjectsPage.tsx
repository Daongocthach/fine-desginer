import { useState } from 'react'
import { Folder } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ListPagination } from '@/common/components/data-table'
import { EmptyState, ErrorBanner, LoadingState } from '@/common/components/feedback'
import { toast } from '@/common/components/ui/sonner'
import { PERMISSIONS } from '@/features/auth/constants'
import { usePermission } from '@/features/auth/hooks'
import { useProjectList, useProjects, type Project } from '@/features/projects'
import { DeleteProjectDialog } from '@/features/projects/components/DeleteProjectDialog'
import { ImportProjectDialog } from '@/features/projects/components/import/ImportProjectDialog'
import { ProjectFormDialog } from '@/features/projects/components/ProjectFormDialog'
import { ProjectMembersDialog } from '@/features/projects/components/ProjectMembersDialog'
import { ProjectStatusDialog } from '@/features/projects/components/ProjectStatusDialog'
import { PublishProjectDialog } from '@/features/projects/components/PublishProjectDialog'
import type { ProjectAction } from '@/features/projects/components/list/project-actions'
import { ProjectReleasesDialog } from '@/features/projects/components/releases/ProjectReleasesDialog'
import { ProjectsTable } from '@/features/projects/components/list/ProjectsTable'
import { ProjectsHeaderActions, ProjectsToolbar } from '@/features/projects/components/list/ProjectsToolbar'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { getErrorMessage } from '@/services/api'

const NO_PROJECTS: Project[] = []

/** The project each dialog acts on; `form.project` is null when creating. */
interface DialogState {
  form: { project: Project | null } | null
  members: Project | null
  status: Project | null
  publish: Project | null
  releases: Project | null
  importing: boolean
  remove: Project | null
}

const CLOSED: DialogState = {
  form: null,
  members: null,
  status: null,
  publish: null,
  releases: null,
  importing: false,
  remove: null,
}

export default function ProjectsPage() {
  const { t } = useTranslation()
  const canCreate = usePermission(PERMISSIONS.projectsCreate)
  const canOpenDesigner = usePermission(PERMISSIONS.designerAccess)
  const projectsQuery = useProjects()
  const projects = projectsQuery.data ?? NO_PROJECTS
  const list = useProjectList(projects)
  const [dialogs, setDialogs] = useState<DialogState>(CLOSED)
  const refreshing = projectsQuery.isFetching && !projectsQuery.isLoading

  const openDialog = (patch: Partial<DialogState>) => setDialogs({ ...CLOSED, ...patch })
  const closeDialog = (name: keyof DialogState) => setDialogs((current) => ({ ...current, [name]: CLOSED[name] }))
  const openCreate = canCreate ? () => openDialog({ form: { project: null } }) : undefined
  const openImport = canCreate ? () => openDialog({ importing: true }) : undefined

  const handleAction = (action: ProjectAction, project: Project) => {
    switch (action) {
      case 'edit':
        return openDialog({ form: { project } })
      case 'members':
        return openDialog({ members: project })
      case 'toggleStatus':
        return openDialog({ status: project })
      case 'publish':
        return openDialog({ publish: project })
      case 'releases':
        return openDialog({ releases: project })
      case 'delete':
        return openDialog({ remove: project })
    }
  }

  const refresh = async () => {
    const result = await projectsQuery.refetch()
    if (!result.error) toast.success(t('projects.toast.refreshed'))
  }

  return (
    <DashboardLayout
      title={t('projects.title')}
      breadcrumb={t('projects.breadcrumb')}
      action={<ProjectsHeaderActions onCreate={openCreate} onImport={openImport} />}
    >
      <div className="flex-1 min-h-0 flex flex-col gap-4">
        {projectsQuery.isError && (
          <ErrorBanner message={getErrorMessage(projectsQuery.error, t('projects.loadError'))} />
        )}

        <ProjectsToolbar
          search={list.search}
          onSearchChange={list.setSearch}
          status={list.status}
          onStatusChange={list.setStatus}
          refreshing={projectsQuery.isLoading || refreshing}
          onRefresh={() => void refresh()}
        />

        {projectsQuery.isLoading ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-border bg-card p-6 shadow-sm">
            <LoadingState message={t('projects.loading')} className="rounded-none border-0" />
          </div>
        ) : list.visible.length === 0 ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-border bg-card p-6 shadow-sm">
            <EmptyState icon={Folder} title={t('projects.empty.title')} description={t('projects.empty.description')} />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            <div className="flex items-center gap-2 border-b border-border px-4 py-3.5">
              <h2 className="text-base font-semibold text-foreground">{t('projects.allProjects')}</h2>
              <span className="text-sm text-muted-foreground">{list.visible.length}</span>
            </div>
            <ProjectsTable
              projects={list.pagination.pageItems}
              canOpenDesigner={canOpenDesigner}
              sort={list.sort}
              onSort={list.toggleSort}
              onAction={handleAction}
            />
            <div className="border-t border-border">
              <ListPagination pagination={list.pagination} itemsLabel={t('pagination.projects')} />
            </div>
          </div>
        )}
      </div>

      <ProjectFormDialog
        open={Boolean(dialogs.form)}
        project={dialogs.form?.project ?? null}
        presetIndex={projects.length}
        onClose={() => closeDialog('form')}
      />
      {dialogs.members && <ProjectMembersDialog project={dialogs.members} onClose={() => closeDialog('members')} />}
      <ProjectStatusDialog project={dialogs.status} onClose={() => closeDialog('status')} />
      <PublishProjectDialog project={dialogs.publish} onClose={() => closeDialog('publish')} />
      <ProjectReleasesDialog project={dialogs.releases} onClose={() => closeDialog('releases')} />
      <ImportProjectDialog open={dialogs.importing} onClose={() => closeDialog('importing')} />
      <DeleteProjectDialog project={dialogs.remove} onClose={() => closeDialog('remove')} />
    </DashboardLayout>
  )
}
