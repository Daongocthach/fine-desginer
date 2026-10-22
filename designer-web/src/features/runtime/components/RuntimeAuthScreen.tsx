import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { LogIn, UserPlus } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { SuccessNotice } from '@/common/components/feedback'
import { Button } from '@/common/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/common/components/ui/card'
import { Input } from '@/common/components/ui/input'
import { useRuntimeLogin, useRuntimeRegister } from '../hooks/useRuntimeSession'
import {
  RUNTIME_EMPLOYEE_CODE_MAX_LENGTH,
  RUNTIME_ORGANIZATION_MAX_LENGTH,
  RUNTIME_PASSWORD_MAX_LENGTH,
  runtimeLoginSchema,
  runtimeRegisterSchema,
  type RuntimeLoginFormValues,
  type RuntimeRegisterFormValues,
} from '../schemas/runtime.schema'
import type { RuntimeAccessInfo } from '../types/runtime.types'
import { runtimeAuthErrorMessage } from '../utils/runtime-auth.utils'

export interface RuntimeAuthScreenProps {
  access: RuntimeAccessInfo
  /** PUBLIC projects can be viewed without signing in. */
  onCancel?: () => void
}

/**
 * Sign-in (and optional registration) with a runtime account of the project:
 * employee code (MSNV) and password; registration also asks the department
 * and workshop.
 */
export function RuntimeAuthScreen({ access, onCancel }: RuntimeAuthScreenProps) {
  const { t } = useTranslation()
  const [view, setView] = useState<'login' | 'register'>('login')
  const [registered, setRegistered] = useState(false)

  return (
    <main className="grid min-h-dvh place-items-center bg-background p-4 text-foreground">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-lg">
            {view === 'login' ? t('runtime.auth.loginTitle') : t('runtime.auth.registerTitle')}
          </CardTitle>
          <CardDescription>{access.projectName || t('runtime.auth.projectFallback')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {registered && view === 'login' && <SuccessNotice message={t('runtime.auth.registered')} />}
          {view === 'login' ? (
            <RuntimeLoginForm projectId={access.projectId} />
          ) : (
            <RuntimeRegisterForm
              projectId={access.projectId}
              requireApproval={access.requireApproval}
              onPendingApproval={() => {
                setRegistered(true)
                setView('login')
              }}
            />
          )}
          <div className="flex flex-col gap-2 border-t border-border pt-3 text-sm">
            {access.allowRegister && (
              <Button
                type="button"
                variant="link"
                className="h-auto p-0"
                onClick={() => setView(view === 'login' ? 'register' : 'login')}
              >
                {view === 'login' ? t('runtime.auth.toRegister') : t('runtime.auth.toLogin')}
              </Button>
            )}
            {onCancel && (
              <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
                {t('runtime.auth.continueAsGuest')}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </main>
  )
}

function RuntimeLoginForm({ projectId }: { projectId: string }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const login = useRuntimeLogin(projectId)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RuntimeLoginFormValues>({
    resolver: zodResolver(runtimeLoginSchema),
    defaultValues: { employeeCode: '', password: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      await login.mutateAsync({ employeeCode: values.employeeCode.trim(), password: values.password })
    } catch (error) {
      setError('root.server', { message: runtimeAuthErrorMessage(error, t, 'login') })
    }
  })

  return (
    <form className="space-y-3" onSubmit={(event) => void onSubmit(event)} noValidate>
      <FormErrorAlert message={errors.root?.server?.message} />
      <Input
        label={t('runtime.auth.employeeCode')}
        autoComplete="username"
        maxLength={RUNTIME_EMPLOYEE_CODE_MAX_LENGTH}
        required
        className="uppercase"
        error={fieldError(errors.employeeCode)}
        {...register('employeeCode')}
      />
      <Input
        label={t('runtime.auth.password')}
        type="password"
        autoComplete="current-password"
        maxLength={RUNTIME_PASSWORD_MAX_LENGTH}
        required
        error={fieldError(errors.password)}
        {...register('password')}
      />
      <Button type="submit" className="w-full gap-2" disabled={isSubmitting}>
        <LogIn size={16} aria-hidden="true" />
        {isSubmitting ? t('runtime.auth.signingIn') : t('runtime.auth.signIn')}
      </Button>
    </form>
  )
}

function RuntimeRegisterForm({
  projectId,
  requireApproval,
  onPendingApproval,
}: {
  projectId: string
  requireApproval: boolean
  /** The account waits for approval; without approval the new account is signed in at once. */
  onPendingApproval: () => void
}) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const registerAccount = useRuntimeRegister(projectId)
  const login = useRuntimeLogin(projectId)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RuntimeRegisterFormValues>({
    resolver: zodResolver(runtimeRegisterSchema),
    defaultValues: { employeeCode: '', department: '', workshop: '', password: '', confirmPassword: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      const employeeCode = values.employeeCode.trim()
      const result = await registerAccount.mutateAsync({
        employeeCode,
        department: values.department.trim(),
        workshop: values.workshop.trim(),
        password: values.password,
      })
      if (result.pendingApproval) onPendingApproval()
      else await login.mutateAsync({ employeeCode, password: values.password })
    } catch (error) {
      setError('root.server', { message: runtimeAuthErrorMessage(error, t, 'register') })
    }
  })

  return (
    <form className="space-y-3" onSubmit={(event) => void onSubmit(event)} noValidate>
      <FormErrorAlert message={errors.root?.server?.message} />
      <Input
        label={t('runtime.auth.employeeCode')}
        autoComplete="username"
        maxLength={RUNTIME_EMPLOYEE_CODE_MAX_LENGTH}
        required
        className="uppercase"
        hint={t('runtime.auth.employeeCodeHint')}
        error={fieldError(errors.employeeCode)}
        {...register('employeeCode')}
      />
      <Input
        enableSymbols
        label={t('runtime.auth.department')}
        autoComplete="organization-title"
        maxLength={RUNTIME_ORGANIZATION_MAX_LENGTH}
        required
        error={fieldError(errors.department)}
        {...register('department')}
      />
      <Input
        enableSymbols
        label={t('runtime.auth.workshop')}
        autoComplete="off"
        maxLength={RUNTIME_ORGANIZATION_MAX_LENGTH}
        required
        error={fieldError(errors.workshop)}
        {...register('workshop')}
      />
      <Input
        label={t('runtime.auth.password')}
        type="password"
        autoComplete="new-password"
        maxLength={RUNTIME_PASSWORD_MAX_LENGTH}
        required
        error={fieldError(errors.password)}
        {...register('password')}
      />
      <Input
        label={t('runtime.auth.confirmPassword')}
        type="password"
        autoComplete="new-password"
        maxLength={RUNTIME_PASSWORD_MAX_LENGTH}
        required
        error={fieldError(errors.confirmPassword)}
        {...register('confirmPassword')}
      />
      {requireApproval && <p className="text-xs text-muted-foreground">{t('runtime.auth.approvalNote')}</p>}
      <Button type="submit" className="w-full gap-2" disabled={isSubmitting}>
        <UserPlus size={16} aria-hidden="true" />
        {isSubmitting ? t('runtime.auth.registering') : t('runtime.auth.register')}
      </Button>
    </form>
  )
}
