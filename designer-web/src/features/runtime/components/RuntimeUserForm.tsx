import { zodResolver } from '@hookform/resolvers/zod'
import { Plus } from 'lucide-react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { useCreateRuntimeUser, useUpdateRuntimeUser, useRuntimeOrganization } from '../hooks/useRuntimeAdmin'
import {
  RUNTIME_EMPLOYEE_CODE_MAX_LENGTH,
  RUNTIME_ORGANIZATION_MAX_LENGTH,
  RUNTIME_PASSWORD_MAX_LENGTH,
  RUNTIME_PASSWORD_MIN_LENGTH,
  runtimeUserCreateSchema,
  runtimeUserEditSchema,
  type RuntimeUserCreateFormValues,
} from '../schemas/runtime.schema'
import type { RuntimeRole, RuntimeUser } from '../types/runtime.types'

export function RuntimeUserForm({
  projectId,
  roles,
  user,
  onSaved,
}: {
  projectId: string
  roles: RuntimeRole[]
  user?: RuntimeUser
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const updateUser = useUpdateRuntimeUser(projectId)
  const createUser = useCreateRuntimeUser(projectId)
  const organization = useRuntimeOrganization(projectId).data
  const listId = `runtime-org-${projectId}`
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RuntimeUserCreateFormValues>({
    resolver: zodResolver(user ? runtimeUserEditSchema : runtimeUserCreateSchema),
    defaultValues: {
      employeeCode: user?.employeeCode ?? '',
      department: user?.department ?? '',
      workshop: user?.workshop ?? '',
      password: '',
      roleId: user?.roleId ?? roles[0]?.id ?? '',
    },
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      const payload = {
        employeeCode: values.employeeCode.trim(),
        department: values.department?.trim() || null,
        workshop: values.workshop?.trim() || null,
        password: values.password,
        roleId: values.roleId,
      }
      if (user) {
        await updateUser.mutateAsync({
          userId: user.id,
          payload: {
            department: payload.department,
            workshop: payload.workshop,
            roleId: payload.roleId,
            ...(values.password ? { password: values.password } : {}),
          },
        })
      } else {
        await createUser.mutateAsync(payload)
      }
      toast.success(
        t(user ? 'runtime.access.userUpdated' : 'runtime.access.userCreated', { name: values.employeeCode }),
      )
      onSaved()
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('runtime.access.saveFailed')) })
    }
  })

  return (
    <form className="space-y-2" onSubmit={(event) => void onSubmit(event)} noValidate>
      <FormErrorAlert message={errors.root?.server?.message} />
      <div className="grid gap-2 sm:grid-cols-2">
        <Input
          label={t('runtime.auth.employeeCode')}
          maxLength={RUNTIME_EMPLOYEE_CODE_MAX_LENGTH}
          autoComplete="off"
          required
          className="uppercase"
          error={fieldError(errors.employeeCode)}
          disabled={!!user}
          {...register('employeeCode')}
        />
        <Input
          label={t('runtime.auth.password')}
          type="password"
          autoComplete="new-password"
          maxLength={RUNTIME_PASSWORD_MAX_LENGTH}
          required={!user}
          hint={t('runtime.access.passwordHint', { min: RUNTIME_PASSWORD_MIN_LENGTH })}
          error={fieldError(errors.password)}
          {...register('password')}
        />
        <Input
          enableSymbols
          label={t('runtime.auth.department')}
          maxLength={RUNTIME_ORGANIZATION_MAX_LENGTH}
          autoComplete="off"
          list={`${listId}-departments`}
          error={fieldError(errors.department)}
          {...register('department')}
        />
        <Input
          enableSymbols
          label={t('runtime.auth.workshop')}
          maxLength={RUNTIME_ORGANIZATION_MAX_LENGTH}
          autoComplete="off"
          list={`${listId}-workshops`}
          error={fieldError(errors.workshop)}
          {...register('workshop')}
        />
        <Controller
          control={control}
          name="roleId"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger label={t('runtime.access.role')} required error={fieldError(errors.roleId)}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {roles.map((role) => (
                  <SelectItem key={role.id} value={role.id}>
                    {role.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>
      <datalist id={`${listId}-departments`}>
        {organization?.departments.map((value) => (
          <option key={value} value={value} />
        ))}
      </datalist>
      <datalist id={`${listId}-workshops`}>
        {organization?.workshops.map((value) => (
          <option key={value} value={value} />
        ))}
      </datalist>
      <div className="flex justify-end">
        <Button type="submit" size="sm" className="gap-1.5" disabled={isSubmitting || roles.length === 0}>
          <Plus size={14} aria-hidden="true" />
          {t(user ? 'common.save' : 'runtime.access.addUser')}
        </Button>
      </div>
    </form>
  )
}
