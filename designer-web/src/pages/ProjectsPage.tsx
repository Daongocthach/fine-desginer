import { listTable } from '@/common/components/ui/list-table'
import { useState } from 'react'
import { Archive, Folder } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ListPagination } from '@/common/components/data-table'
import { EmptyState, ErrorBanner, LoadingState } from '@/common/components/feedback'
import { PERMISSIONS } from '@/features/auth/constants'
import { usePermission } from '@/features/auth/hooks'
import { useProjectList, useProjects, type Project } from '@/features/projects'
import { ArchiveProjectDialog } from '@/features/projects/components/ArchiveProjectDialog'
import { DeleteProjectDialog } from '@/features/projects/components/DeleteProjectDialog'
import { ImportProjectDialog } from '@/features/projects/components/import/ImportProjectDialog'
import { ProjectFormDialog } from '@/features/projects/components/ProjectFormDialog'
import { ProjectMembersDialog } from '@/features/projects/components/ProjectMembersDialog'
import { ProjectStatusDialog } from '@/features/projects/components/ProjectStatusDialog'
import { PublishProjectDialog } from '@/features/projects/components/PublishProjectDialog'
import type { ProjectAction } from '@/features/projects/components/list/project-actions'
import { ProjectReleasesDialog } from '@/features/projects/components/releases/ProjectReleasesDialog'
import { ProjectsGrid } from '@/features/projects/components/list/ProjectsGrid'
import { ProjectsTable } from '@/features/projects/components/list/ProjectsTable'
import { ProjectsPageHeader } from '@/features/projects/components/list/ProjectsPageHeader'
import { ProjectsPagination } from '@/features/projects/components/list/ProjectsPagination'
import { ProjectsToolbar } from '@/features/projects/components/list/ProjectsToolbar'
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
  archive: Project | null
  remove: Project | null
}

const CLOSED: DialogState = {
  form: null,
  members: null,
  status: null,
  publish: null,
  releases: null,
  importing: false,
  archive: null,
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
      case 'archive':
      case 'restore':
        return openDialog({ archive: project })
      case 'delete':
        return openDialog({ remove: project })
    }
  }

  return (
    <DashboardLayout contentClassName="projects-ui bg-pj-bg text-pj-fg md:px-8 md:py-6">
      <ProjectsPageHeader onCreate={openCreate} onImport={openImport} />
      <div className="flex-1 min-h-0 flex flex-col">
        {projectsQuery.isError && (
          <ErrorBanner message={getErrorMessage(projectsQuery.error, t('projects.loadError'))} />
        )}

        <ProjectsToolbar
          search={list.search}
          onSearchChange={list.setSearch}
          scope={list.scope}
          onScopeChange={list.setScope}
          activeCount={list.activeCount}
          archivedCount={list.archivedCount}
          sort={list.sort}
          onSortChange={list.setSort}
          viewMode={list.viewMode}
          onViewModeChange={list.setViewMode}
        />

        {projectsQuery.isLoading ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-pj-border bg-pj-surface p-6 shadow-pj-xs">
            <LoadingState message={t('projects.loading')} className="rounded-none border-0" />
          </div>
        ) : list.visible.length === 0 ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-pj-border bg-pj-surface p-6 shadow-pj-xs">
            {list.scope === 'archived' && list.archivedCount === 0 ? (
              <EmptyState
                icon={Archive}
                title={t('projects.empty.archivedTitle')}
                description={t('projects.empty.archivedDescription')}
              />
            ) : (
              <EmptyState
                icon={Folder}
                title={t('projects.empty.title')}
                description={t('projects.empty.description')}
              />
            )}
          </div>
        ) : list.viewMode === 'grid' ? (
          <div className="flex min-h-0 flex-1 flex-col gap-4">
            <div className="min-h-0 flex-1 overflow-y-auto">
              <ProjectsGrid
                projects={list.pagination.pageItems}
                canOpenDesigner={canOpenDesigner}
                onAction={handleAction}
              />
            </div>
            <ListPagination pagination={list.pagination} itemsLabel={t('pagination.projects')} variant="card" />
          </div>
        ) : (
          <div className={listTable.container}>
            <div className={listTable.scroll}>
              <ProjectsTable
                projects={list.pagination.pageItems}
                canOpenDesigner={canOpenDesigner}
                sort={list.sort}
                onSort={list.toggleSort}
                onAction={handleAction}
              />
            </div>
            <ProjectsPagination pagination={list.pagination} />
          </div>
        )}
      </div>

      <ProjectFormDialog
        open={Boolean(dialogs.form)}
        project={dialogs.form?.project ?? null}
        onClose={() => closeDialog('form')}
      />
      {dialogs.members && <ProjectMembersDialog project={dialogs.members} onClose={() => closeDialog('members')} />}
      <ProjectStatusDialog project={dialogs.status} onClose={() => closeDialog('status')} />
      <PublishProjectDialog project={dialogs.publish} onClose={() => closeDialog('publish')} />
      <ProjectReleasesDialog project={dialogs.releases} onClose={() => closeDialog('releases')} />
      <ImportProjectDialog open={dialogs.importing} onClose={() => closeDialog('importing')} />
      <ArchiveProjectDialog project={dialogs.archive} onClose={() => closeDialog('archive')} />
      <DeleteProjectDialog project={dialogs.remove} onClose={() => closeDialog('remove')} />
    </DashboardLayout>
  )
}
