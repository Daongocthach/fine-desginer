import { useTranslation } from 'react-i18next'
import { FolderPlus, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

export interface ScreenGroupHeaderActionsProps {
  groupName: string
  onCreateChild: () => void
  onRename: () => void
  onDelete: () => void
}

/** Icon buttons shown on a group's header: add a child group, rename and delete. Groups are reordered by dragging. */
export function ScreenGroupHeaderActions({
  groupName,
  onCreateChild,
  onRename,
  onDelete,
}: ScreenGroupHeaderActionsProps) {
  const { t } = useTranslation()
  const iconButton = 'h-5 w-5'
  return (
    <>
      <SimpleTooltip content={t('designer.screensTab.createSubGroup')}>
        <Button type="button" variant="ghost" size="icon-xs" className={iconButton} onClick={onCreateChild} aria-label={t('designer.screensTab.createSubGroupNamed', { name: groupName })}>
          <FolderPlus size={11} />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content={t('designer.screensTab.renameGroup')}>
        <Button type="button" variant="ghost" size="icon-xs" className={iconButton} onClick={onRename} aria-label={t('designer.screensTab.editGroupNamed', { name: groupName })}>
          <Pencil size={11} />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content={t('designer.screensTab.deleteGroup')}>
        <Button type="button" variant="ghost" size="icon-xs" className={`${iconButton} text-muted-foreground hover:text-destructive`} onClick={onDelete} aria-label={t('designer.screensTab.deleteGroupNamed', { name: groupName })}>
          <Trash2 size={11} />
        </Button>
      </SimpleTooltip>
    </>
  )
}
