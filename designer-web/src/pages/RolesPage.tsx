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
      <div className="space-y-4">
        {matrixQuery.isError && (
          <Alert variant="destructive" className="rounded-md p-3 text-sm">
            <AlertDescription className="text-sm">
              {getErrorMessage(matrixQuery.error, t('roles.loadError'))}
            </AlertDescription>
          </Alert>
        )}

        <div className="overflow-hidden rounded-md border border-border bg-card">
          {matrixQuery.isLoading ? (
            <LoadingState message={t('roles.loading')} className="rounded-none border-0" />
          ) : !matrix || matrix.permissions.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">{t('roles.empty')}</p>
          ) : (
            <PermissionMatrixTable matrix={matrix} />
          )}
        </div>
      </div>

      <RoleFormDialog open={roleOpen} onOpenChange={setRoleOpen} />
    </DashboardLayout>
  )
}
