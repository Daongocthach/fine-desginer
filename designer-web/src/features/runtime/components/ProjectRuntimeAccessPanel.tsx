import { ShieldCheck, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { getErrorMessage } from '@/services/api'
import { useRuntimeRoles } from '../hooks/useRuntimeAdmin'
import { RuntimeRolesSection } from './RuntimeRolesSection'
import { RuntimeSettingsSection } from './RuntimeSettingsSection'
import { RuntimeUsersSection } from './RuntimeUsersSection'

export interface ProjectRuntimeAccessPanelProps {
  projectId: string
  /** Project ADMIN: may change settings, roles and accounts. */
  canManage: boolean
  onClose: () => void
}

/** Runtime sign-in of a project: mode, roles and runtime accounts. */
export function ProjectRuntimeAccessPanel({ projectId, canManage, onClose }: ProjectRuntimeAccessPanelProps) {
  const { t } = useTranslation()
  const rolesQuery = useRuntimeRoles(projectId)
  const roles = rolesQuery.data ?? []

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-5">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <ShieldCheck size={18} className="text-primary" aria-hidden="true" />
          {t('runtime.access.title')}
        </h2>
        <SimpleTooltip content={t('common.close')}>
          <Button type="button" variant="ghost" size="icon-sm" onClick={onClose} aria-label={t('common.close')}>
            <X size={16} />
          </Button>
        </SimpleTooltip>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        {!canManage && (
          <Alert role="note" className="bg-muted/50 p-3 text-muted-foreground">
            <AlertDescription>{t('runtime.access.readOnly')}</AlertDescription>
          </Alert>
        )}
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
