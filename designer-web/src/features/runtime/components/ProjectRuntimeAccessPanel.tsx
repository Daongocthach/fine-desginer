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
    <RuntimeDatabaseSection
      projectId={projectId}
      canManage={canManage}
      title={t('runtime.access.title')}
      notice={
        canManage ? undefined : (
          <Alert role="note" className="bg-muted/50 p-3 text-muted-foreground">
            <AlertDescription>{t('runtime.access.readOnly')}</AlertDescription>
          </Alert>
        )
      }
    />
  )
}
