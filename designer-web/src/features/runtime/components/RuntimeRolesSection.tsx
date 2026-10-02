import { Plus, Trash2 } from 'lucide-react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { Switch } from '@/common/components/ui/switch'
import { getErrorMessage } from '@/services/api'
import { useCreateRuntimeRole, useDeleteRuntimeRole, useUpdateRuntimeRole } from '../hooks/useRuntimeAdmin'
import {
  RUNTIME_ROLE_CODE_MAX_LENGTH,
  RUNTIME_ROLE_NAME_MAX_LENGTH,
  runtimeRoleCreateSchema,
  type RuntimeRoleCreateFormValues,
} from '../schemas/runtime.schema'
import type { RuntimeRole } from '../types/runtime.types'

export interface RuntimeRolesSectionProps {
  projectId: string
  roles: RuntimeRole[]
  canManage: boolean
}

/** Runtime roles of the project; widgets are shown or hidden per role. */
export function RuntimeRolesSection({ projectId, roles, canManage }: RuntimeRolesSectionProps) {
  const { t } = useTranslation()
  const updateRole = useUpdateRuntimeRole(projectId)
  const deleteRole = useDeleteRuntimeRole(projectId)

  const setCanWrite = (role: RuntimeRole, canWrite: boolean) =>
    updateRole.mutate(
      { roleId: role.id, payload: { canWrite } },
      { onError: (error) => toast.error(getErrorMessage(error, t('runtime.access.saveFailed'))) },
    )
  const remove = (role: RuntimeRole) =>
    deleteRole.mutate(role.id, {
      onSuccess: () => toast.success(t('runtime.access.roleDeleted', { name: role.name })),
      onError: (error) => toast.error(getErrorMessage(error, t('runtime.access.roleDeleteFailed'))),
    })

  return (
    <section className="space-y-3 rounded-xl border border-border p-4">
      <div>
        <h3 className="text-sm font-semibold">{t('runtime.access.rolesTitle')}</h3>
        <p className="text-xs text-muted-foreground">{t('runtime.access.rolesDescription')}</p>
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
        {roles.map((role) => (
          <li key={role.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{role.name}</p>
              <p className="font-mono text-[11px] text-muted-foreground">{role.code}</p>
            </div>
            <Badge variant="outline" size="sm">
              {t('runtime.access.userCount', { count: role.userCount })}
            </Badge>
            <span className="flex items-center gap-2 text-xs">
              <span id={`role-write-${role.id}`}>{t('runtime.access.canWrite')}</span>
              <Switch
                checked={role.canWrite}
                onCheckedChange={(value) => setCanWrite(role, value)}
                disabled={!canManage || updateRole.isPending}
                aria-labelledby={`role-write-${role.id}`}
              />
            </span>
            {canManage && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={deleteRole.isPending || role.userCount > 0 || roles.length <= 1}
                onClick={() => remove(role)}
                aria-label={t('runtime.access.deleteRole', { name: role.name })}
                title={
                  role.userCount > 0
                    ? t('runtime.access.roleInUse')
                    : t('runtime.access.deleteRole', { name: role.name })
                }
              >
                <Trash2 size={14} />
              </Button>
            )}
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
    control,
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RuntimeRoleCreateFormValues>({
    resolver: zodResolver(runtimeRoleCreateSchema),
    defaultValues: { name: '', code: '', canWrite: false },
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      const role = await createRole.mutateAsync({
        name: values.name.trim(),
        code: values.code.trim().toUpperCase(),
        canWrite: values.canWrite,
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
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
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
        <Controller
          control={control}
          name="canWrite"
          render={({ field }) => (
            <span className="flex h-9 items-center gap-2 text-xs">
              <span id="new-role-write">{t('runtime.access.canWrite')}</span>
              <Switch checked={field.value} onCheckedChange={field.onChange} aria-labelledby="new-role-write" />
            </span>
          )}
        />
        <Button type="submit" variant="outline" className="gap-1.5" disabled={isSubmitting}>
          <Plus size={14} aria-hidden="true" />
          {t('runtime.access.addRole')}
        </Button>
      </div>
    </form>
  )
}
