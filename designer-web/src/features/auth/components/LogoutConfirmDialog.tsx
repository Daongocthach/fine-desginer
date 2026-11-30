import { LogOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'
import { ROUTES } from '@/constants/routes'
import { useLogout } from '../hooks/useLogout'

interface LogoutConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Confirms sign-out, then sends the user to the sign-in page even if the server call fails. */
export function LogoutConfirmDialog({ open, onOpenChange }: LogoutConfirmDialogProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { logout, isPending } = useLogout()

  const confirmLogout = async () => {
    try {
      await logout()
    } catch {
      // The local session is already cleared; the revoked cookie expires on its own.
    } finally {
      onOpenChange(false)
      navigate(ROUTES.login)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
        <AlertDialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span className="flex shrink-0 items-center justify-center rounded-md bg-destructive/10 p-2 text-destructive">
              <LogOut size={20} aria-hidden="true" />
            </span>
            <AlertDialogTitle>{t('auth.logoutModal.title')}</AlertDialogTitle>
          </div>
          <AlertDialogDescription>{t('auth.logoutModal.description')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{t('auth.logoutModal.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={(event) => {
              event.preventDefault()
              void confirmLogout()
            }}
            className="border-destructive/20 bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            <LogOut size={16} aria-hidden="true" />
            {isPending ? t('common.loading') : t('auth.logoutModal.confirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
