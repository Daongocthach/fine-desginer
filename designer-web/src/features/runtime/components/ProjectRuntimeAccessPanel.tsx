import { SidebarPanelTitle } from '@/common/components/ui/sidebar-panel'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { getErrorMessage } from '@/services/api'
import { useRuntimeRoles } from '../hooks/useRuntimeAdmin'
import { RuntimeDatabaseSection } from './RuntimeDatabaseSection'
import { RuntimeRolesSection } from './RuntimeRolesSection'
import { RuntimeSettingsSection } from './RuntimeSettingsSection'
import { RuntimeUsersSection } from './RuntimeUsersSection'

export interface ProjectRuntimeAccessPanelProps {
  projectId: string
  /** Project ADMIN: may change settings, roles and accounts. */
  canManage: boolean
}

/** Runtime sign-in of a project: mode, roles and runtime accounts. */
export function ProjectRuntimeAccessPanel({ projectId, canManage }: ProjectRuntimeAccessPanelProps) {
  const { t } = useTranslation()
  const rolesQuery = useRuntimeRoles(projectId)
  const roles = rolesQuery.data ?? []

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex min-h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <SidebarPanelTitle>{t('runtime.access.title')}</SidebarPanelTitle>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 [&>*+*]:border-t [&>*+*]:border-border [&>*+*]:pt-4">
        {!canManage && (
          <Alert role="note" className="bg-muted/50 p-3 text-muted-foreground">
            <AlertDescription>{t('runtime.access.readOnly')}</AlertDescription>
          </Alert>
        )}
        <RuntimeDatabaseSection projectId={projectId} canManage={canManage} />
        <RuntimeSettingsSection projectId={projectId} roles={roles} canManage={canManage} />
        {rolesQuery.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {getErrorMessage(rolesQuery.error, t('runtime.access.loadError'))}
          </p>
        ) : rolesQuery.isPending ? (
          <p role="status">{t('runtime.access.loading')}</p>
        ) : (
          <RuntimeRolesSection projectId={projectId} roles={roles} canManage={canManage} />
        )}
        {canManage && <RuntimeUsersSection projectId={projectId} roles={roles} />}
      </div>
    </div>
  )
}
