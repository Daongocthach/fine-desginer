import { useState } from 'react'
import { Trash2, Users } from 'lucide-react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { SidebarAddButton } from '@/common/components/ui/sidebar-panel'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useProjectScreens } from '@/features/screens/hooks'
import { getErrorMessage } from '@/services/api'
import { useCreateRuntimeRole, useDeleteRuntimeRole, useUpdateRuntimeRole } from '../hooks/useRuntimeAdmin'
import {
  RUNTIME_ROLE_CODE_MAX_LENGTH,
  RUNTIME_ROLE_NAME_MAX_LENGTH,
  runtimeRoleCreateSchema,
  type RuntimeRoleCreateFormValues,
} from '../schemas/runtime.schema'
import type { RuntimeRole, RuntimeRolePayload } from '../types/runtime.types'
import { RuntimeSectionHeader } from './RuntimeSectionHeader'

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
  const [creating, setCreating] = useState(false)

  const save = (role: RuntimeRole, payload: RuntimeRolePayload) =>
    updateRole.mutate(
      { roleId: role.id, payload },
      { onError: (error) => toast.error(getErrorMessage(error, t('runtime.access.saveFailed'))) },
    )
  const remove = (role: RuntimeRole) =>
    deleteRole.mutate(role.id, {
      onSuccess: () => toast.success(t('runtime.access.roleDeleted', { name: role.name })),
      onError: (error) => toast.error(getErrorMessage(error, t('runtime.access.roleDeleteFailed'))),
    })

  const disabled = !canManage || updateRole.isPending
  return (
    <section className="space-y-3">
      <RuntimeSectionHeader
        title={t('runtime.access.rolesTitle')}
        action={
          canManage && (
            <SidebarAddButton label={t('runtime.access.addRole')} onClick={() => setCreating((open) => !open)} />
          )
        }
      />
      {creating && <CreateRoleForm projectId={projectId} onDone={() => setCreating(false)} />}
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
        {roles.map((role) => (
          <li key={role.id} className="space-y-2 px-3 py-2.5">
            <div className="flex items-center gap-2">
              <p className="min-w-0 truncate text-xs font-medium">{role.name}</p>
              <span className="shrink-0 font-mono text-3xs text-muted-foreground">{role.code}</span>
              <SimpleTooltip content={t('runtime.access.accounts')}>
                <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-2xs text-muted-foreground tabular-nums">
                  <Users size={12} aria-hidden="true" />
                  {role.userCount}
                </span>
              </SimpleTooltip>
              {canManage && (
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
                      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      disabled={deleteRole.isPending || role.isSystem || role.userCount > 0 || roles.length <= 1}
                      onClick={() => remove(role)}
                      aria-label={t('runtime.access.deleteRole', { name: role.name })}
                    >
                      <Trash2 size={13} />
                    </Button>
                  </span>
                </SimpleTooltip>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-2xs text-muted-foreground">{t('runtime.access.startupScreen')}</span>
              <Select
                value={role.startupScreenId ?? PROJECT_STARTUP}
                onValueChange={(value) => save(role, { startupScreenId: value === PROJECT_STARTUP ? null : value })}
                disabled={disabled}
              >
                <SelectTrigger
                  aria-label={t('runtime.access.startupScreenOf', { name: role.name })}
                  className="h-7 min-w-0 flex-1 text-xs"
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
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function CreateRoleForm({ projectId, onDone }: { projectId: string; onDone: () => void }) {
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
      onDone()
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('runtime.access.saveFailed')) })
    }
  })

  return (
    <form
      className="space-y-2 rounded-lg border border-border bg-muted/30 p-3"
      onSubmit={(event) => void onSubmit(event)}
      noValidate
    >
      <FormErrorAlert message={errors.root?.server?.message} />
      <Input
        label={t('runtime.access.roleName')}
        maxLength={RUNTIME_ROLE_NAME_MAX_LENGTH}
        required
        autoFocus
        className="h-8 text-xs"
        error={fieldError(errors.name)}
        {...register('name')}
      />
      <Input
        label={t('runtime.access.roleCode')}
        maxLength={RUNTIME_ROLE_CODE_MAX_LENGTH}
        required
        className="h-8 font-mono text-xs uppercase"
        error={fieldError(errors.code)}
        {...register('code')}
      />
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" size="sm" disabled={isSubmitting}>
          {t('runtime.access.addRole')}
        </Button>
      </div>
    </form>
  )
}
