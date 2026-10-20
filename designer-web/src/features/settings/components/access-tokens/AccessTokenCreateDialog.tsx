import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, FormSelect, useFieldError } from '@/common/components/form'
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
import { getErrorMessage } from '@/services/api'
import { useCreateAccessToken } from '../../hooks/useAccessTokens'
import {
  ACCESS_TOKEN_EXPIRIES,
  ACCESS_TOKEN_NAME_MAX_LENGTH,
  ACCESS_TOKEN_SCOPES,
  accessTokenSchema,
  type AccessTokenFormValues,
} from '../../schemas/access-token.schema'
import { claudeMcpCommand, toCreateAccessTokenPayload } from '../../utils/mcp-setup.utils'
import { CopyableCode } from './CopyableCode'

interface AccessTokenCreateDialogProps {
  open: boolean
  serverUrl: string
  onClose: () => void
}

export function AccessTokenCreateDialog({ open, serverUrl, onClose }: AccessTokenCreateDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {open && <AccessTokenCreateForm serverUrl={serverUrl} onClose={onClose} />}
    </Dialog>
  )
}

function AccessTokenCreateForm({ serverUrl, onClose }: Omit<AccessTokenCreateDialogProps, 'open'>) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const createToken = useCreateAccessToken()
  /** The new token: shown once, never fetched again. */
  const [token, setToken] = useState<string | null>(null)
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AccessTokenFormValues>({
    resolver: zodResolver(accessTokenSchema),
    defaultValues: { name: '', scope: 'WRITE', expiry: '90' },
  })
  const scopeOptions = useMemo(
    () => ACCESS_TOKEN_SCOPES.map((scope) => ({ value: scope, label: t(`settings.accessTokens.scope.${scope}`) })),
    [t],
  )
  const expiryOptions = useMemo(
    () =>
      ACCESS_TOKEN_EXPIRIES.map((expiry) => ({
        value: expiry,
        label:
          expiry === 'never'
            ? t('settings.accessTokens.expiry.never')
            : t('settings.accessTokens.expiry.days', { count: Number(expiry) }),
      })),
    [t],
  )

  const onSubmit = handleSubmit(async (values) => {
    try {
      const created = await createToken.mutateAsync(toCreateAccessTokenPayload(values))
      setToken(created.token)
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('settings.accessTokens.createError')) })
    }
  })

  if (token)
    return (
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('settings.accessTokens.createdTitle')}</DialogTitle>
          <DialogDescription>{t('settings.accessTokens.createdDescription')}</DialogDescription>
        </DialogHeader>
        <div
          role="alert"
          className="flex gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs leading-5 text-amber-700 dark:text-amber-300"
        >
          <TriangleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          <p>{t('settings.accessTokens.onceWarning')}</p>
        </div>
        <CopyableCode label={t('settings.accessTokens.token')} value={token} />
        <CopyableCode label={t('settings.accessTokens.claudeCode')} value={claudeMcpCommand(serverUrl, token)} />
        <DialogFooter className="border-t border-border pt-4">
          <Button type="button" onClick={onClose}>
            {t('settings.accessTokens.done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    )

  return (
    <DialogContent className="max-w-lg">
      <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
        <DialogHeader>
          <DialogTitle>{t('settings.accessTokens.createTitle')}</DialogTitle>
          <DialogDescription>{t('settings.accessTokens.createDescription')}</DialogDescription>
        </DialogHeader>
        <Input
          enableSymbols
          label={t('settings.accessTokens.nameLabel')}
          placeholder={t('settings.accessTokens.namePlaceholder')}
          required
          maxLength={ACCESS_TOKEN_NAME_MAX_LENGTH}
          error={fieldError(errors.name)}
          {...register('name')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormSelect
            control={control}
            name="scope"
            label={t('settings.accessTokens.scopeLabel')}
            hint={t('settings.accessTokens.scopeHint')}
            options={scopeOptions}
          />
          <FormSelect
            control={control}
            name="expiry"
            label={t('settings.accessTokens.expiryLabel')}
            options={expiryOptions}
          />
        </div>
        <FormErrorAlert message={errors.root?.server?.message} />
        <DialogFooter className="border-t border-border pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? t('settings.accessTokens.creating') : t('settings.accessTokens.createBtn')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
