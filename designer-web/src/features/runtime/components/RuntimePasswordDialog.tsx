import { useState } from 'react'
import { useTranslation } from 'react-i18next'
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
import { RUNTIME_PASSWORD_MAX_LENGTH, RUNTIME_PASSWORD_MIN_LENGTH } from '../schemas/runtime.schema'

export interface RuntimePasswordDialogProps {
  /** Employee code of the account. */
  name: string
  pending: boolean
  /** Sets the new password (the account is signed out everywhere); rejects with the server error. */
  onSubmit: (password: string) => Promise<void>
  onClose: () => void
}

/** New password for a runtime account (designer console and runtime account list). */
export function RuntimePasswordDialog({ name, pending, onSubmit, onClose }: RuntimePasswordDialogProps) {
  const { t } = useTranslation()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string>()

  const submit = async () => {
    if (password.length < RUNTIME_PASSWORD_MIN_LENGTH) {
      setError(t('validation.minLength', { min: RUNTIME_PASSWORD_MIN_LENGTH }))
      return
    }
    try {
      await onSubmit(password)
      onClose()
    } catch (submitError) {
      setError(getErrorMessage(submitError, t('runtime.access.saveFailed')))
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('runtime.access.resetPasswordTitle')}</DialogTitle>
          <DialogDescription>{t('runtime.access.resetPasswordDescription', { name })}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
          noValidate
        >
          <Input
            label={t('runtime.access.newPassword')}
            type="password"
            autoComplete="new-password"
            maxLength={RUNTIME_PASSWORD_MAX_LENGTH}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={error}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={pending}>
              {t('runtime.access.resetPasswordConfirm')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
