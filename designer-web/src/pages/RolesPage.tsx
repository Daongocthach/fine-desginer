import { LoadingState } from '@/common/components/feedback'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { useAccessControlMatrix } from '@/features/access-control'
import { PermissionMatrixTable } from '@/features/access-control/components/PermissionMatrixTable'
import { RoleFormDialog } from '@/features/access-control/components/RoleFormDialog'
import { RolesPageHeader } from '@/features/access-control/components/RolesPageHeader'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { getErrorMessage } from '@/services/api'

export default function RolesPage() {
  const { t } = useTranslation()
  const matrixQuery = useAccessControlMatrix()
  const [roleOpen, setRoleOpen] = useState(false)
  const matrix = matrixQuery.data

  return (
    <DashboardLayout contentClassName="projects-ui bg-pj-bg text-pj-fg md:px-8 md:py-6">
      <RolesPageHeader onCreate={() => setRoleOpen(true)} />
      <div className="flex-1 min-h-0 flex flex-col gap-4">
        {matrixQuery.isError && (
          <Alert variant="destructive" className="rounded-md p-3 text-sm">
            <AlertDescription className="text-sm">
              {getErrorMessage(matrixQuery.error, t('roles.loadError'))}
            </AlertDescription>
          </Alert>
        )}

        {matrixQuery.isLoading ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-pj-border bg-pj-surface p-6 shadow-pj-xs">
            <LoadingState message={t('roles.loading')} className="rounded-none border-0" />
          </div>
        ) : !matrix || matrix.permissions.length === 0 ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-pj-border bg-pj-surface p-6 shadow-pj-xs">
            <p className="text-pj-body text-pj-muted">{t('roles.empty')}</p>
          </div>
        ) : (
          <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-pj-border bg-pj-surface shadow-pj-xs">
            <div className="min-h-0 overflow-auto scrollbar-visible">
              <PermissionMatrixTable matrix={matrix} />
            </div>
          </div>
        )}
      </div>

      <RoleFormDialog open={roleOpen} onOpenChange={setRoleOpen} />
    </DashboardLayout>
  )
}
