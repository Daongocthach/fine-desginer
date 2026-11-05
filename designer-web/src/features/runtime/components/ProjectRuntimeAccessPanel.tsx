import { useState, type ReactNode } from 'react'
import { SidebarPanelTitle } from '@/common/components/ui/sidebar-panel'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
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

type RuntimeDataTab = 'users' | 'roles' | 'settings' | 'database'

/** Runtime data of a project, one tab per part: accounts, roles, sign-in settings and database. */
export function ProjectRuntimeAccessPanel({ projectId, canManage }: ProjectRuntimeAccessPanelProps) {
  const { t } = useTranslation()
  const rolesQuery = useRuntimeRoles(projectId)
  const roles = rolesQuery.data ?? []

  const tabs: RuntimeDataTab[] = canManage ? ['users', 'roles', 'settings', 'database'] : ['roles', 'settings', 'database']
  // Permissions may load after mount: until a tab is picked, open the first one available.
  const [picked, setPicked] = useState<RuntimeDataTab | null>(null)
  const tab = picked && tabs.includes(picked) ? picked : tabs[0]
  const rolesGate = (content: ReactNode) =>
    rolesQuery.isError ? (
      <p role="alert" className="text-sm text-destructive">
        {getErrorMessage(rolesQuery.error, t('runtime.access.loadError'))}
      </p>
    ) : rolesQuery.isPending ? (
      <p role="status" className="text-sm text-muted-foreground">
        {t('runtime.access.loading')}
      </p>
    ) : (
      content
    )

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex min-h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <SidebarPanelTitle>{t('runtime.access.title')}</SidebarPanelTitle>
      </header>
      <Tabs value={tab} onValueChange={(value) => setPicked(value as RuntimeDataTab)} className="min-h-0 flex-1">
        <TabsList
          aria-label={t('runtime.access.tabsLabel')}
          className="h-10 shrink-0 gap-1 overflow-x-auto border-b border-border px-2"
        >
          {tabs.map((id) => (
            <TabsTrigger
              key={id}
              value={id}
              className="h-full border-b-2 border-transparent px-2 text-xs text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:font-semibold data-[state=active]:text-primary"
            >
              {t(`runtime.access.tabs.${id}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        {!canManage && (
          <Alert role="note" className="mx-3 mt-3 w-auto bg-muted/50 p-3 text-muted-foreground">
            <AlertDescription>{t('runtime.access.readOnly')}</AlertDescription>
          </Alert>
        )}
        {canManage && (
          <TabsContent value="users" className="min-h-0 flex-1 overflow-y-auto p-3">
            {rolesGate(<RuntimeUsersSection projectId={projectId} roles={roles} />)}
          </TabsContent>
        )}
        <TabsContent value="roles" className="min-h-0 flex-1 overflow-y-auto p-3">
          {rolesGate(<RuntimeRolesSection projectId={projectId} roles={roles} canManage={canManage} />)}
        </TabsContent>
        <TabsContent value="settings" className="min-h-0 flex-1 overflow-y-auto p-3">
          <RuntimeSettingsSection projectId={projectId} roles={roles} canManage={canManage} />
        </TabsContent>
        <TabsContent value="database" className="min-h-0 flex-1 overflow-y-auto p-3">
          <RuntimeDatabaseSection projectId={projectId} canManage={canManage} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
