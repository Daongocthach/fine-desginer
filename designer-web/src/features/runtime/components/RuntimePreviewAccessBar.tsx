import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, LogIn, LogOut, UserRound } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { useRuntimePreviewLogin } from '../hooks/useRuntimeAdmin'
import {
  RUNTIME_EMPLOYEE_CODE_MAX_LENGTH,
  RUNTIME_PASSWORD_MAX_LENGTH,
  runtimeLoginSchema,
  type RuntimeLoginFormValues,
} from '../schemas/runtime.schema'
import type { RuntimePreviewViewer, RuntimeRole, RuntimeUser } from '../types/runtime.types'
import { runtimeAuthErrorMessage } from '../utils/runtime-auth.utils'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

const AS_DESIGNER = '__designer__'
const AS_GUEST = '__guest__'

export interface RuntimePreviewAccessBarProps {
  projectId: string
  /** Draft roles of the project. */
  roles: RuntimeRole[]
  viewer: RuntimePreviewViewer
  onChange: (viewer: RuntimePreviewViewer) => void
}

/**
 * Preview toolbar: run the draft as the designer (everything), as a runtime
 * role, or signed in with a runtime test account, to check what each role
 * sees before publishing.
 */
export function RuntimePreviewAccessBar({ projectId, roles, viewer, onChange }: RuntimePreviewAccessBarProps) {
  const { t } = useTranslation()
  const [signingIn, setSigningIn] = useState(false)

  return (
    <div className="fixed right-2 top-2 z-50 flex items-center gap-1 rounded-xl border border-border/60 bg-background/90 p-1 text-xs text-foreground shadow-sm backdrop-blur">
      <span className="flex items-center gap-1 px-1.5 font-medium text-muted-foreground">
        <Eye size={14} aria-hidden="true" />
        {t('runtime.preview.draft')}
      </span>
      {viewer.kind === 'account' ? (
        <>
          <span className="flex items-center gap-1.5 px-2">
            <UserRound size={14} aria-hidden="true" />
            <span className="font-mono font-medium">{viewer.user.employeeCode}</span>
            <span className="text-muted-foreground">· {viewer.user.role?.name ?? t('runtime.access.unknownRole')}</span>
          </span>
          <SimpleTooltip content={t('runtime.preview.signOut')}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => onChange({ kind: 'anonymous' })}
              aria-label={t('runtime.preview.signOut')}
            >
              <LogOut size={14} />
            </Button>
          </SimpleTooltip>
        </>
      ) : (
        <>
          <div className="w-44">
            <Select
              value={viewer.kind === 'role' ? viewer.roleId : viewer.kind === 'anonymous' ? AS_GUEST : AS_DESIGNER}
              onValueChange={(value) =>
                onChange(
                  value === AS_DESIGNER
                    ? { kind: 'designer' }
                    : value === AS_GUEST
                      ? { kind: 'anonymous' }
                      : { kind: 'role', roleId: value },
                )
              }
            >
              <SelectTrigger aria-label={t('runtime.preview.viewAs')} className="h-7 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="text-xs">
                <SelectItem value={AS_DESIGNER}>{t('runtime.preview.asDesigner')}</SelectItem>
                <SelectItem value={AS_GUEST}>{t('runtime.preview.asGuest')}</SelectItem>
                {roles.map((role) => (
                  <SelectItem key={role.id} value={role.id}>
                    {t('runtime.preview.asRole', { name: role.name })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="button" variant="ghost" size="xs" className="gap-1.5" onClick={() => setSigningIn(true)}>
            <LogIn size={14} aria-hidden="true" />
            {t('runtime.preview.testAccount')}
          </Button>
        </>
      )}
      {signingIn && (
        <PreviewLoginDialog
          projectId={projectId}
          onSignedIn={(user) => {
            onChange({ kind: 'account', user })
            setSigningIn(false)
          }}
          onClose={() => setSigningIn(false)}
        />
      )}
    </div>
  )
}

function PreviewLoginDialog({
  projectId,
  onSignedIn,
  onClose,
}: {
  projectId: string
  onSignedIn: (user: RuntimeUser) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const login = useRuntimePreviewLogin(projectId)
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
      onSignedIn(await login.mutateAsync({ employeeCode: values.employeeCode.trim(), password: values.password }))
    } catch (error) {
      setError('root.server', { message: runtimeAuthErrorMessage(error, t, 'login') })
    }
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('runtime.preview.testAccountTitle')}</DialogTitle>
          <DialogDescription className="sr-only">{t('runtime.preview.testAccountDescription')}</DialogDescription>
        </DialogHeader>
        <form className="space-y-3" onSubmit={(event) => void onSubmit(event)} noValidate>
          <FormErrorAlert message={errors.root?.server?.message} />
          <Input
            label={t('runtime.auth.employeeCode')}
            autoComplete="off"
            maxLength={RUNTIME_EMPLOYEE_CODE_MAX_LENGTH}
            required
            className="uppercase"
            error={fieldError(errors.employeeCode)}
            {...register('employeeCode')}
          />
          <Input
            label={t('runtime.auth.password')}
            type="password"
            autoComplete="off"
            maxLength={RUNTIME_PASSWORD_MAX_LENGTH}
            required
            error={fieldError(errors.password)}
            {...register('password')}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" className="gap-1.5" disabled={isSubmitting}>
              <LogIn size={14} aria-hidden="true" />
              {isSubmitting ? t('runtime.auth.signingIn') : t('runtime.auth.signIn')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
