import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Check, KeyRound, Plus, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, FormSelect, useFieldError } from '@/common/components/form'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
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
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Check size={17} aria-hidden="true" />
            </div>
            <div>
              <DialogTitle>{t('settings.accessTokens.createdTitle')}</DialogTitle>
              <DialogDescription className="sr-only">{t('settings.accessTokens.createdDescription')}</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <Alert variant="warning" className="rounded-xl border-warning/25 p-3 leading-5">
          <TriangleAlert aria-hidden="true" />
          <AlertDescription className="leading-5">{t('settings.accessTokens.onceWarning')}</AlertDescription>
        </Alert>
        <CopyableCode label={t('settings.accessTokens.token')} value={token} highlighted />
        <CopyableCode label={t('settings.accessTokens.claudeCode')} value={claudeMcpCommand(serverUrl, token)} />
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            <Check size={16} aria-hidden="true" />
            {t('settings.accessTokens.done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    )

  return (
    <DialogContent className="max-w-lg">
      <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
              <KeyRound size={17} aria-hidden="true" />
            </div>
            <div>
              <DialogTitle>{t('settings.accessTokens.createTitle')}</DialogTitle>
              <DialogDescription className="sr-only">{t('settings.accessTokens.createDescription')}</DialogDescription>
            </div>
          </div>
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
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            <Plus size={16} aria-hidden="true" />
            {isSubmitting ? t('settings.accessTokens.creating') : t('settings.accessTokens.createBtn')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
