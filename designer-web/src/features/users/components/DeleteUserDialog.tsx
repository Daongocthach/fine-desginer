import { Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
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
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import type { User } from '@/types/user.types'
import { useDeleteUser } from '../hooks/useUsers'

export function DeleteUserDialog({ user, onClose }: { user: User | null; onClose: () => void }) {
  const { t } = useTranslation()
  const deleteUser = useDeleteUser()

  const confirm = async () => {
    if (!user) return
    try {
      await deleteUser.mutateAsync(user.id)
      onClose()
    } catch (error) {
      toast.error(getErrorMessage(error, t('users.deleteError')))
    }
  }

  return (
    <AlertDialog open={Boolean(user)} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="text-destructive">{t('users.deleteModal.title')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('users.deleteModal.description', {
              name: user?.displayName || user?.username,
              username: user?.username,
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteUser.isPending}>{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => {
              event.preventDefault()
              void confirm()
            }}
            disabled={deleteUser.isPending}
            className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
          >
            <Trash2 size={16} aria-hidden="true" />
            {deleteUser.isPending ? t('users.deleteModal.deleting') : t('users.deleteModal.confirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
