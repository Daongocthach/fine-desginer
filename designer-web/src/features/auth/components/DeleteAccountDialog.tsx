import { useId, useState } from 'react'
import { Info, Trash2, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { FormErrorAlert } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { ROUTES } from '@/constants/routes'
import { ApiError, getErrorMessage } from '@/services/api'
import type { User } from '@/types/user.types'
import { useDeleteAccount } from '../hooks/useDeleteAccount'
import { PasswordField } from './PasswordField'

/** Server refusal codes of `POST /auth/delete-account`, shown in the interface language. */
const ERROR_KEYS: Record<string, string> = {
  INVALID_PASSWORD: 'profile.deleteAccount.errors.invalidPassword',
  LAST_ADMIN: 'profile.deleteAccount.errors.lastAdmin',
  OWNS_PROJECTS: 'profile.deleteAccount.errors.ownsProjects',
}

interface DeleteAccountDialogProps {
  user: User
  open: boolean
  onOpenChange: (open: boolean) => void
}

function DeleteAccountForm({ user, onCancel }: { user: User; onCancel: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const confirmId = useId()
  const deleteAccount = useDeleteAccount()
  const [confirmation, setConfirmation] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const matches = confirmation.trim() === user.username
  const pending = deleteAccount.isPending

  const submit = async () => {
    setError('')
    try {
      await deleteAccount.mutateAsync({ password })
      navigate(ROUTES.login, { replace: true })
    } catch (failure) {
      const key = failure instanceof ApiError && failure.code ? ERROR_KEYS[failure.code] : undefined
      setError(key ? t(key) : getErrorMessage(failure, t('profile.deleteAccount.errors.generic')))
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (matches && password && !pending) void submit()
      }}
    >
      <div className="space-y-4 p-6">
        <div className="flex items-start gap-3.5 pr-6">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <TriangleAlert size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <DialogTitle className="text-base font-semibold leading-tight">
              {t('profile.deleteAccount.dialogTitle')}
            </DialogTitle>
            <DialogDescription className="mt-1 text-pj-body leading-relaxed text-foreground/75">
              {t('profile.deleteAccount.dialogDescriptionBefore')}{' '}
              <strong className="font-semibold text-foreground">{user.displayName || user.username}</strong>{' '}
              {t('profile.deleteAccount.dialogDescriptionAfter')}
            </DialogDescription>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-xs text-destructive">
          <Info size={16} className="shrink-0" aria-hidden="true" />
          <span>{t('profile.deleteAccount.signOutNotice')}</span>
        </div>
        <FormErrorAlert message={error || undefined} />
        <div className="space-y-1.5">
          <Label htmlFor={confirmId} className="text-xs font-medium text-foreground/85">
            {t('profile.deleteAccount.typeToConfirmBefore')}{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs font-medium text-foreground">
              {user.username}
            </code>{' '}
            {t('profile.deleteAccount.typeToConfirmAfter')}
          </Label>
          <Input
            id={confirmId}
            value={confirmation}
            autoComplete="off"
            spellCheck={false}
            className="font-mono focus-visible:border-destructive focus-visible:ring-destructive/20"
            onChange={(event) => setConfirmation(event.target.value)}
          />
          <p className="text-xs text-muted-foreground">{t('profile.deleteAccount.typeToConfirmHint')}</p>
        </div>
        <PasswordField
          label={t('profile.currentPassword')}
          autoComplete="current-password"
          maxLength={72}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </div>
      <div className="flex items-center justify-end gap-3 border-t border-border bg-muted/40 px-6 py-4">
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" variant="destructive" disabled={!matches || !password || pending}>
          <Trash2 size={16} aria-hidden="true" />
          {pending ? t('profile.deleteAccount.deleting') : t('profile.deleteAccount.confirm')}
        </Button>
      </div>
    </form>
  )
}

/** Stitch "Xoá tài khoản?" dialog: type the username and the password, then delete and sign out. */
export function DeleteAccountDialog({ user, open, onOpenChange }: DeleteAccountDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[460px] gap-0 overflow-hidden p-0">
        {/* Mounted only while open, so each opening starts empty. */}
        {open && <DeleteAccountForm user={user} onCancel={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}
