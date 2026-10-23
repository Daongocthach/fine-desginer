import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { RuntimeAuthControls } from '@/features/widgets/hooks/useRuntimeAuth'
import type { AuthActionType, AuthField } from '@/features/widgets/constants/runtime-auth.constants'
import type { RuntimeUser } from '../types/runtime.types'
import { runtimeAuthErrorMessage } from '../utils/runtime-auth.utils'
import { useRuntimePreviewLogin } from './useRuntimeAdmin'

export interface PreviewAuthControlsOptions {
  projectId: string | undefined
  /** LOGIN with a test account: the preview runs as that account. */
  onSignedIn: (user: RuntimeUser) => void
  /** LOGOUT: the preview runs as a viewer who is not signed in. */
  onSignedOut: () => void
}

type Fields = Partial<Record<AuthField, string>>

/**
 * Account actions of sign-in screens in the designer preview: LOGIN checks a
 * runtime test account (no runtime session is created) and LOGOUT returns to
 * the guest view. Registration and account management only run in the runtime.
 */
export function usePreviewAuthControls({
  projectId,
  onSignedIn,
  onSignedOut,
}: PreviewAuthControlsOptions): RuntimeAuthControls {
  const { t } = useTranslation()
  const login = useRuntimePreviewLogin(projectId ?? '')
  const [fields, setFields] = useState<Fields>({})
  const [message, setMessage] = useState<RuntimeAuthControls['message']>(null)

  const setField = useCallback((field: AuthField, value: string) => {
    setFields((current) => ({ ...current, [field]: value }))
  }, [])

  const run = useCallback(
    async (action: AuthActionType): Promise<boolean> => {
      if (action === 'LOGIN') {
        const employeeCode = fields.employeeCode?.trim() ?? ''
        const password = fields.password ?? ''
        if (!employeeCode || !password) {
          setMessage({ text: t('runtime.auth.fillCredentials'), tone: 'error' })
          return false
        }
        try {
          const user = await login.mutateAsync({ employeeCode, password })
          setFields({})
          setMessage(null)
          onSignedIn(user)
          return true
        } catch (error) {
          setMessage({ text: runtimeAuthErrorMessage(error, t, 'login'), tone: 'error' })
          return false
        }
      }
      if (action === 'LOGOUT') {
        setFields({})
        setMessage(null)
        onSignedOut()
        return true
      }
      setMessage({ text: t('runtime.preview.runtimeOnly'), tone: 'info' })
      return false
    },
    [fields, login, onSignedIn, onSignedOut, t],
  )

  return useMemo(() => ({ fields, setField, message, run }), [fields, message, run, setField])
}
