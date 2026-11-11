import { LoadingState } from '@/common/components/feedback'
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { useAccessControlMatrix } from '@/features/access-control'
import { PermissionMatrixTable } from '@/features/access-control/components/PermissionMatrixTable'
import { RoleFormDialog } from '@/features/access-control/components/RoleFormDialog'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { getErrorMessage } from '@/services/api'

export default function RolesPage() {
  const { t } = useTranslation()
  const matrixQuery = useAccessControlMatrix()
  const [roleOpen, setRoleOpen] = useState(false)
  const matrix = matrixQuery.data

  return (
    <DashboardLayout
      title={t('roles.title')}
      breadcrumb={t('roles.breadcrumb')}
      action={
        <Button size="sm" onClick={() => setRoleOpen(true)}>
          <Plus size={15} /> {t('roles.addRole')}
        </Button>
      }
    >
      <div className="flex-1 min-h-0 flex flex-col gap-4">
        {matrixQuery.isError && (
          <Alert variant="destructive" className="rounded-md p-3 text-sm">
            <AlertDescription className="text-sm">
              {getErrorMessage(matrixQuery.error, t('roles.loadError'))}
            </AlertDescription>
          </Alert>
        )}

        {matrixQuery.isLoading ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border bg-card p-6">
            <LoadingState message={t('roles.loading')} className="rounded-none border-0" />
          </div>
        ) : !matrix || matrix.permissions.length === 0 ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border bg-card p-6">
            <p className="text-sm text-muted-foreground">{t('roles.empty')}</p>
          </div>
        ) : (
          <PermissionMatrixTable matrix={matrix} />
        )}
      </div>

      <RoleFormDialog open={roleOpen} onOpenChange={setRoleOpen} />
    </DashboardLayout>
  )
}
