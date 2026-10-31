import { useTranslation } from 'react-i18next'
import { Checkbox } from '@/common/components/ui/checkbox'
import { toast } from '@/common/components/ui/sonner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { getErrorMessage } from '@/services/api'
import { getRoleLabel } from '@/utils/role-label'
import { useSetRolePermission } from '../hooks/useAccessControl'
import type { AccessControlMatrix } from '../types'
import { canTogglePermission } from '../utils/permission-matrix.utils'

/** Roles as columns, permissions as rows. ADMIN always keeps every permission; cells the server would refuse are locked. */
export function PermissionMatrixTable({ matrix }: { matrix: AccessControlMatrix }) {
  const { t } = useTranslation()
  const setRolePermission = useSetRolePermission()
  const currentUser = useAuthStore(selectCurrentUser)

  const toggle = async (roleId: string, permissionId: string, enabled: boolean) => {
    try {
      await setRolePermission.mutateAsync({ roleId, permissionId, enabled })
    } catch (error) {
      toast.error(getErrorMessage(error, t('roles.saveError')))
    }
  }

  return (
    <Table wrapperClassName="max-w-full">
      <TableHeader>
        <TableRow className="bg-muted/50 hover:bg-muted/50">
          <TableHead className="w-12 text-center">#</TableHead>
          <TableHead className="sticky left-0 z-20 min-w-72 border-r border-border bg-muted">
            {t('roles.permissionCount', { permissions: matrix.permissions.length, roles: matrix.roles.length })}
          </TableHead>
          {matrix.roles.map((role) => (
            <TableHead key={role.id} className="min-w-32 border-l border-border text-center normal-case">
              <span className="text-xs font-semibold text-foreground">{getRoleLabel(t, role.code, role.name)}</span>
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {matrix.permissions.map((permission, index) => (
          <TableRow key={permission.id}>
            <TableCell className="text-center text-muted-foreground">{index + 1}</TableCell>
            <TableCell className="sticky left-0 z-10 border-r border-border bg-card font-medium text-foreground group-hover:bg-muted">
              {permission.name}
            </TableCell>
            {matrix.roles.map((role) => {
              const granted = role.permissionIds.includes(permission.id)
              return (
                <TableCell key={role.id} className="border-l border-border text-center">
                  <Checkbox
                    checked={granted}
                    disabled={
                      setRolePermission.isPending ||
                      !canTogglePermission(currentUser, role.code, permission.code, granted)
                    }
                    aria-label={t('roles.toggleAria', {
                      permission: permission.name,
                      role: getRoleLabel(t, role.code, role.name),
                    })}
                    onCheckedChange={(next) => {
                      if (typeof next === 'boolean') void toggle(role.id, permission.id, next)
                    }}
                  />
                </TableCell>
              )
            })}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
