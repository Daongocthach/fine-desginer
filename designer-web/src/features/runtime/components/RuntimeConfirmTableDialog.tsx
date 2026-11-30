import { useState } from 'react'
import { AlertTriangle, Eraser, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { Spinner } from '@/common/components/ui/spinner'

export interface RuntimeConfirmTableDialogProps {
  open: boolean
  onClose: () => void
  tableName: string
  action: 'drop' | 'truncate'
  onConfirm: () => Promise<void> | void
  isPending?: boolean
}

/**
 * Confirmation dialog requiring the user to type the exact table name before
 * dropping the table or truncating all of its data.
 */
export function RuntimeConfirmTableDialog({
  open,
  onClose,
  tableName,
  action,
  onConfirm,
  isPending = false,
}: RuntimeConfirmTableDialogProps) {
  const { t } = useTranslation()
  const [typedName, setTypedName] = useState('')

  const isMatch = typedName.trim() === tableName
  const isDrop = action === 'drop'

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setTypedName('')
      onClose()
    }
  }

  const handleConfirm = async () => {
    if (!isMatch || isPending) return
    await onConfirm()
    setTypedName('')
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <div className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="size-5 shrink-0" />
            <AlertDialogTitle>
              {isDrop
                ? t('runtime.database.confirm.dropTitle', { name: tableName })
                : t('runtime.database.confirm.truncateTitle', { name: tableName })}
            </AlertDialogTitle>
          </div>
          <AlertDialogDescription className="text-xs text-muted-foreground pt-1">
            {isDrop
              ? t('runtime.database.confirm.dropDesc', { name: tableName })
              : t('runtime.database.confirm.truncateDesc', { name: tableName })}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-2 py-2">
          <Label htmlFor="confirm-table-name-input" className="text-xs font-normal">
            {t('runtime.database.confirm.typeToConfirm', { name: tableName })}
          </Label>
          <Input
            id="confirm-table-name-input"
            value={typedName}
            onChange={(e) => setTypedName(e.target.value)}
            placeholder={t('runtime.database.confirm.namePlaceholder')}
            autoFocus
            className="font-mono text-xs"
            disabled={isPending}
          />
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{t('common.cancel')}</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={!isMatch || isPending}
            onClick={handleConfirm}
            className="gap-1.5"
          >
            {isPending ? (
              <Spinner className="size-3.5" />
            ) : isDrop ? (
              <Trash2 size={16} aria-hidden="true" />
            ) : (
              <Eraser size={16} aria-hidden="true" />
            )}
            {isDrop ? t('runtime.database.menu.deleteTable') : t('runtime.database.menu.truncateTable')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
