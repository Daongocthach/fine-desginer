import { SidebarPanelTitle } from '@/common/components/ui/sidebar-panel'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { RuntimeDatabaseSection } from './RuntimeDatabaseSection'

export interface ProjectRuntimeAccessPanelProps {
  projectId: string
  /** Project ADMIN: may create/delete backups and browse tables. */
  canManage: boolean
}

/** Project runtime SQLite database: info, tables with row counts, and backups. */
export function ProjectRuntimeAccessPanel({ projectId, canManage }: ProjectRuntimeAccessPanelProps) {
  const { t } = useTranslation()

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex min-h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <SidebarPanelTitle>{t('runtime.access.title')}</SidebarPanelTitle>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        {!canManage && (
          <Alert role="note" className="bg-muted/50 p-3 text-muted-foreground">
            <AlertDescription>{t('runtime.access.readOnly')}</AlertDescription>
          </Alert>
        )}
        <RuntimeDatabaseSection projectId={projectId} canManage={canManage} />
      </div>
    </div>
  )
}
