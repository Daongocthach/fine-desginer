import { Plus, Trash2 } from 'lucide-react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useProjectScreens } from '@/features/screens/hooks'
import { getErrorMessage } from '@/services/api'
import { RUNTIME_PERMISSIONS } from '../constants/runtime.constants'
import { useCreateRuntimeRole, useDeleteRuntimeRole, useUpdateRuntimeRole } from '../hooks/useRuntimeAdmin'
import {
  RUNTIME_ROLE_CODE_MAX_LENGTH,
  RUNTIME_ROLE_NAME_MAX_LENGTH,
  runtimeRoleCreateSchema,
  type RuntimeRoleCreateFormValues,
} from '../schemas/runtime.schema'
import type { RuntimePermission, RuntimeRole, RuntimeRolePayload } from '../types/runtime.types'

const PROJECT_STARTUP = '__project__'

export interface RuntimeRolesSectionProps {
  projectId: string
  roles: RuntimeRole[]
  canManage: boolean
}

/**
 * Runtime roles of the project and what each may do (permission matrix) and
 * open first. Screens and widgets are shown or hidden per role from their own
 * properties. Applied when published.
 */
export function RuntimeRolesSection({ projectId, roles, canManage }: RuntimeRolesSectionProps) {
  const { t } = useTranslation()
  const screensQuery = useProjectScreens(projectId)
  const screens = screensQuery.data ?? []
  const updateRole = useUpdateRuntimeRole(projectId)
  const deleteRole = useDeleteRuntimeRole(projectId)

  const save = (role: RuntimeRole, payload: RuntimeRolePayload) =>
    updateRole.mutate(
      { roleId: role.id, payload },
      { onError: (error) => toast.error(getErrorMessage(error, t('runtime.access.saveFailed'))) },
    )
  const togglePermission = (role: RuntimeRole, permission: RuntimePermission, checked: boolean) =>
    save(role, {
      permissions: RUNTIME_PERMISSIONS.filter((code) =>
        code === permission ? checked : role.permissions.includes(code),
      ),
    })
  const remove = (role: RuntimeRole) =>
    deleteRole.mutate(role.id, {
      onSuccess: () => toast.success(t('runtime.access.roleDeleted', { name: role.name })),
      onError: (error) => toast.error(getErrorMessage(error, t('runtime.access.roleDeleteFailed'))),
    })

  const disabled = !canManage || updateRole.isPending
  return (
    <section className="space-y-3 rounded-xl border border-border p-4">
      <div>
        <h3 className="text-sm font-semibold">{t('runtime.access.rolesTitle')}</h3>
        <p className="text-xs text-muted-foreground">{t('runtime.access.rolesDescription')}</p>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table className="text-xs">
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-36">{t('runtime.access.role')}</TableHead>
              <TableHead className="min-w-40">{t('runtime.access.startupScreen')}</TableHead>
              {RUNTIME_PERMISSIONS.map((permission) => (
                <TableHead key={permission} className="text-center">
                  <SimpleTooltip content={t(`runtime.permissions.${permission}.hint`)}>
                    <span tabIndex={0} className="cursor-help">
                      {t(`runtime.permissions.${permission}.label`)}
                    </span>
                  </SimpleTooltip>
                </TableHead>
              ))}
              <TableHead className="text-right">{t('runtime.access.accounts')}</TableHead>
              {canManage && (
                <TableHead>
                  <span className="sr-only">{t('common.actions')}</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {roles.map((role) => (
              <TableRow key={role.id}>
                <TableCell>
                  <p className="truncate font-medium">{role.name}</p>
                  <p className="font-mono text-3xs text-muted-foreground">{role.code}</p>
                </TableCell>
                <TableCell>
                  <Select
                    value={role.startupScreenId ?? PROJECT_STARTUP}
                    onValueChange={(value) => save(role, { startupScreenId: value === PROJECT_STARTUP ? null : value })}
                    disabled={disabled}
                  >
                    <SelectTrigger
                      aria-label={t('runtime.access.startupScreenOf', { name: role.name })}
                      className="h-8 text-xs"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="text-xs">
                      <SelectItem value={PROJECT_STARTUP}>{t('runtime.access.projectStartupScreen')}</SelectItem>
                      {screens.map((screen) => (
                        <SelectItem key={screen.id} value={screen.id}>
                          {screen.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
                {RUNTIME_PERMISSIONS.map((permission) => (
                  <TableCell key={permission} className="text-center">
                    <Checkbox
                      checked={role.permissions.includes(permission)}
                      onCheckedChange={(value) => togglePermission(role, permission, value === true)}
                      disabled={disabled}
                      aria-label={t('runtime.access.permissionOf', {
                        permission: t(`runtime.permissions.${permission}.label`),
                        name: role.name,
                      })}
                    />
                  </TableCell>
                ))}
                <TableCell className="text-right">
                  <Badge variant="outline" size="sm">
                    {role.userCount}
                  </Badge>
                </TableCell>
                {canManage && (
                  <TableCell className="text-right">
                    <SimpleTooltip
                      content={
                        role.isSystem
                          ? t('runtime.access.systemRole')
                          : role.userCount > 0
                            ? t('runtime.access.roleInUse')
                            : t('runtime.access.deleteRole', { name: role.name })
                      }
                    >
                      {/* Disabled buttons swallow pointer events, so the wrapper is the tooltip trigger. */}
                      <span tabIndex={0} className="inline-flex">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                          disabled={deleteRole.isPending || role.isSystem || role.userCount > 0 || roles.length <= 1}
                          onClick={() => remove(role)}
                          aria-label={t('runtime.access.deleteRole', { name: role.name })}
                        >
                          <Trash2 size={14} />
                        </Button>
                      </span>
                    </SimpleTooltip>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="space-y-0.5 text-2xs leading-relaxed text-muted-foreground">
        {RUNTIME_PERMISSIONS.map((permission) => (
          <li key={permission}>
            <span className="font-medium text-foreground">{t(`runtime.permissions.${permission}.label`)}</span>
            {': '}
            {t(`runtime.permissions.${permission}.hint`)}
          </li>
        ))}
      </ul>
      {canManage && <CreateRoleForm projectId={projectId} />}
    </section>
  )
}

function CreateRoleForm({ projectId }: { projectId: string }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const createRole = useCreateRuntimeRole(projectId)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RuntimeRoleCreateFormValues>({
    resolver: zodResolver(runtimeRoleCreateSchema),
    defaultValues: { name: '', code: '', permissions: [] },
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      const role = await createRole.mutateAsync({
        name: values.name.trim(),
        code: values.code.trim().toUpperCase(),
        permissions: values.permissions,
      })
      toast.success(t('runtime.access.roleCreated', { name: role.name }))
      reset()
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('runtime.access.saveFailed')) })
    }
  })

  return (
    <form className="space-y-2" onSubmit={(event) => void onSubmit(event)} noValidate>
      <FormErrorAlert message={errors.root?.server?.message} />
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Input
          label={t('runtime.access.roleName')}
          maxLength={RUNTIME_ROLE_NAME_MAX_LENGTH}
          required
          error={fieldError(errors.name)}
          {...register('name')}
        />
        <Input
          label={t('runtime.access.roleCode')}
          maxLength={RUNTIME_ROLE_CODE_MAX_LENGTH}
          required
          className="font-mono uppercase"
          error={fieldError(errors.code)}
          {...register('code')}
        />
        <Button type="submit" variant="outline" className="gap-1.5" disabled={isSubmitting}>
          <Plus size={14} aria-hidden="true" />
          {t('runtime.access.addRole')}
        </Button>
      </div>
    </form>
  )
}
