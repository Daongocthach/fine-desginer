import { useTranslation } from 'react-i18next'
import { CopyPlus, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { Screen } from '@/features/screens/types'
import { cn } from '@/utils/cn'

export interface ScreenRowActionsProps {
  screen: Screen
  buttonClassName?: string
  onEdit: () => void
  onDuplicate: () => void
  duplicatePending: boolean
  onDelete: () => void
  deleteDisabled: boolean
  deleteTooltip: string
}

/** Edit, duplicate and delete buttons of one screen in the list. */
export function ScreenRowActions({
  screen,
  buttonClassName,
  onEdit,
  onDuplicate,
  duplicatePending,
  onDelete,
  deleteDisabled,
  deleteTooltip,
}: ScreenRowActionsProps) {
  const { t } = useTranslation()
  return (
    <>
      <SimpleTooltip content={t('common.edit')}>
        <Button type="button" variant="ghost" size="icon-xs" className={buttonClassName} onClick={onEdit} aria-label={t('designer.screensTab.editNamed', { name: screen.name })}>
          <Pencil size={12} />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content={t('designer.screensTab.duplicate')}>
        <Button type="button" variant="ghost" size="icon-xs" className={buttonClassName} onClick={onDuplicate} disabled={duplicatePending} aria-label={t('designer.screensTab.duplicateNamed', { name: screen.name })}>
          <CopyPlus size={12} />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content={deleteTooltip}>
        <span className="inline-flex">
          <Button type="button" variant="ghost" size="icon-xs" className={cn(buttonClassName, 'text-muted-foreground hover:text-destructive')} onClick={onDelete} disabled={deleteDisabled} aria-label={t('designer.screensTab.deleteNamed', { name: screen.name })}>
            <Trash2 size={12} />
          </Button>
        </span>
      </SimpleTooltip>
    </>
  )
}
