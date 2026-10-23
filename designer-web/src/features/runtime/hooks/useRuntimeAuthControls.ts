import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { RuntimeAuthControls } from '@/features/widgets/hooks/useRuntimeAuth'
import type { AuthActionType, AuthField } from '@/features/widgets/constants/runtime-auth.constants'
import { canSeeAccounts, runtimeAuthErrorMessage } from '../utils/runtime-auth.utils'
import { useRuntimeSessionStore } from '../stores/runtime-session.store'
import { useRuntimeLogin, useRuntimeLogout, useRuntimeRegister } from './useRuntimeSession'

export interface RuntimeAuthControlsOptions {
  projectId: string
  /** After a sign-in (or a registration that signs in at once). */
  onSignedIn: () => void
  onSignedOut: () => void
  onManageAccounts: () => void
}

type Fields = Partial<Record<AuthField, string>>

/**
 * Account actions of the project's own sign-in screens at runtime: LOGIN and
 * REGISTER read the screen's form fields, LOGOUT ends the session and
 * MANAGE_ACCOUNTS opens the account list for roles allowed to see it.
 */
export function useRuntimeAuthControls({
  projectId,
  onSignedIn,
  onSignedOut,
  onManageAccounts,
}: RuntimeAuthControlsOptions): RuntimeAuthControls {
  const { t } = useTranslation()
  const login = useRuntimeLogin(projectId)
  const register = useRuntimeRegister(projectId)
  const logout = useRuntimeLogout(projectId)
  const [fields, setFields] = useState<Fields>({})
  const [message, setMessage] = useState<RuntimeAuthControls['message']>(null)

  const setField = useCallback((field: AuthField, value: string) => {
    setFields((current) => ({ ...current, [field]: value }))
  }, [])

  const signIn = useCallback(
    async (employeeCode: string, password: string) => {
      await login.mutateAsync({ employeeCode, password })
      setFields({})
      setMessage(null)
      onSignedIn()
    },
    [login, onSignedIn],
  )

  const run = useCallback(
    async (action: AuthActionType): Promise<boolean> => {
      const employeeCode = fields.employeeCode?.trim() ?? ''
      const password = fields.password ?? ''
      if (action === 'LOGIN') {
        if (!employeeCode || !password) {
          setMessage({ text: t('runtime.auth.fillCredentials'), tone: 'error' })
          return false
        }
        try {
          await signIn(employeeCode, password)
          return true
        } catch (error) {
          setMessage({ text: runtimeAuthErrorMessage(error, t, 'login'), tone: 'error' })
          return false
        }
      }
      if (action === 'REGISTER') {
        const department = fields.department?.trim() ?? ''
        const workshop = fields.workshop?.trim() ?? ''
        if (!employeeCode || !password || !department || !workshop) {
          setMessage({ text: t('runtime.auth.fillRegistration'), tone: 'error' })
          return false
        }
        // The confirmation is only checked when the screen has that field.
        if (fields.confirmPassword !== undefined && fields.confirmPassword !== password) {
          setMessage({ text: t('auth.passwordsDoNotMatch'), tone: 'error' })
          return false
        }
        try {
          const result = await register.mutateAsync({ employeeCode, password, department, workshop })
          if (result.pendingApproval) {
            setFields({})
            setMessage({ text: t('runtime.auth.registered'), tone: 'info' })
          } else await signIn(employeeCode, password)
          return true
        } catch (error) {
          setMessage({ text: runtimeAuthErrorMessage(error, t, 'register'), tone: 'error' })
          return false
        }
      }
      if (action === 'LOGOUT') {
        await logout.mutateAsync().catch(() => undefined)
        setFields({})
        setMessage(null)
        onSignedOut()
        return true
      }
      // MANAGE_ACCOUNTS
      if (!canSeeAccounts(useRuntimeSessionStore.getState().user?.role?.permissions)) {
        setMessage({ text: t('runtime.accounts.forbidden'), tone: 'error' })
        return false
      }
      onManageAccounts()
      return true
    },
    [fields, logout, onManageAccounts, onSignedOut, register, signIn, t],
  )

  return useMemo(() => ({ fields, setField, message, run }), [fields, message, run, setField])
}
