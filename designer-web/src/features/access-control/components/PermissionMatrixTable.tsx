import { useTranslation } from 'react-i18next'
import { Checkbox } from '@/common/components/ui/checkbox'
import { toast } from '@/common/components/ui/sonner'
import { cn } from '@/utils/cn'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { getErrorMessage } from '@/services/api'
import { getRoleLabel } from '@/utils/role-label'
import { useSetRolePermission } from '../hooks/useAccessControl'
import type { AccessControlMatrix } from '../types'
import { canTogglePermission } from '../utils/permission-matrix.utils'

const HEAD_CLASS =
  'h-11 bg-pj-surface px-4 text-pj-body font-medium normal-case tracking-normal text-pj-fg-2 whitespace-nowrap'
const CELL_CLASS = 'px-4 py-2.5 text-pj-body'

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
    <Table
      wrapperClassName="h-auto min-h-0 flex-none rounded-none border-0 bg-pj-surface scrollbar-visible"
      className="border-separate border-spacing-0 text-left"
    >
      <TableHeader className="sticky top-0 z-20 [&_tr]:border-0">
        <TableRow className="border-0 hover:bg-transparent [&>th]:border-b [&>th]:border-pj-border">
          <TableHead className={cn(HEAD_CLASS, 'w-12 text-center')}>#</TableHead>
          <TableHead className={cn(HEAD_CLASS, 'sticky left-0 z-20 min-w-72')}>
            {t('roles.permissionCount', { permissions: matrix.permissions.length, roles: matrix.roles.length })}
          </TableHead>
          {matrix.roles.map((role) => (
            <TableHead key={role.id} className={cn(HEAD_CLASS, 'min-w-32 text-center')}>
              {getRoleLabel(t, role.code, role.name)}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody className="divide-y-0">
        {matrix.permissions.map((permission, index) => (
          <TableRow
            key={permission.id}
            className="group border-0 transition-colors hover:bg-pj-row-hover [&>td]:border-b [&>td]:border-pj-divider last:[&>td]:border-b-0"
          >
            <TableCell className={cn(CELL_CLASS, 'text-center text-pj-muted')}>{index + 1}</TableCell>
            <TableCell
              className={cn(
                CELL_CLASS,
                'sticky left-0 z-10 bg-pj-surface font-medium text-pj-fg transition-colors group-hover:bg-pj-row-hover',
              )}
            >
              {permission.name}
            </TableCell>
            {matrix.roles.map((role) => {
              const granted = role.permissionIds.includes(permission.id)
              return (
                <TableCell key={role.id} className={cn(CELL_CLASS, 'text-center')}>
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
