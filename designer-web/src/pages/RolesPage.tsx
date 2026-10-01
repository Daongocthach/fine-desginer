import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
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
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {getErrorMessage(matrixQuery.error, t('roles.loadError'))}
          </p>
        )}

        <div className="overflow-hidden rounded-md border border-border bg-card">
          {matrixQuery.isLoading ? (
            <p className="p-6 text-sm text-muted-foreground" role="status">
              {t('roles.loading')}
            </p>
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
