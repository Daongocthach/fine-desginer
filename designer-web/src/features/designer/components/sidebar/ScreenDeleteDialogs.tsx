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
import type { Screen, ScreenGroup } from '@/features/screens/types'

export interface ScreenDeleteDialogsProps {
  screenToDelete: Screen | null
  groupToDelete: ScreenGroup | null
  onCancelScreen: () => void
  onConfirmScreen: () => void
  onCancelGroup: () => void
  onConfirmGroup: () => void
}

/** Confirmation dialogs for deleting a screen or a group of screens. */
export function ScreenDeleteDialogs({
  screenToDelete,
  groupToDelete,
  onCancelScreen,
  onConfirmScreen,
  onCancelGroup,
  onConfirmGroup,
}: ScreenDeleteDialogsProps) {
  const { t } = useTranslation()
  return (
    <>
      <AlertDialog open={Boolean(groupToDelete)} onOpenChange={(open) => !open && onCancelGroup()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('designer.screensTab.deleteGroupTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('designer.screensTab.deleteGroupDescription', { name: groupToDelete?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={onConfirmGroup}>
              <Trash2 size={16} aria-hidden="true" />
              {t('designer.screensTab.deleteGroup')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={Boolean(screenToDelete)} onOpenChange={(open) => !open && onCancelScreen()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('designer.screensTab.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('designer.screensTab.deleteDescription', { name: screenToDelete?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={onConfirmScreen}>
              <Trash2 size={16} aria-hidden="true" />
              {t('designer.screensTab.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
