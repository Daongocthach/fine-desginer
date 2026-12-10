import { useTranslation } from 'react-i18next'
import { ArrowRightLeft, BellRing, Pencil, SquareArrowOutUpRight, Trash2 } from 'lucide-react'
import { ContextMenuItem, ContextMenuSeparator } from '@/common/components/ui/context-menu'
import { DropdownMenuItem, DropdownMenuSeparator } from '@/common/components/ui/dropdown-menu'

export interface TagRowMenuProps {
  variant?: 'dropdown' | 'context'
  canEdit: boolean
  /** Hidden while picking: the usages dialog picks tags through the tag manager itself. */
  showUsages: boolean
  onMonitor: () => void
  /** Points the canvas at the widgets using the tag. */
  onWhereUsed: () => void
  /** Opens the tag cross-reference dialog (replace tag). */
  onReplaceTag: () => void
  onEdit: () => void
  onDelete: () => void
}

/** Actions of one tag row, rendered inside either the three-dot dropdown or the right-click context menu. */
export function TagRowMenu({
  variant = 'dropdown',
  canEdit,
  showUsages,
  onMonitor,
  onWhereUsed,
  onReplaceTag,
  onEdit,
  onDelete,
}: TagRowMenuProps) {
  const { t } = useTranslation()
  const Item = variant === 'context' ? ContextMenuItem : DropdownMenuItem
  const MenuSeparator = variant === 'context' ? ContextMenuSeparator : DropdownMenuSeparator

  return (
    <>
      <Item onSelect={onMonitor}>
        <BellRing aria-hidden="true" />
        {t('designer.dataTab.menu.alarmSettings')}
      </Item>
      {showUsages && (
        <Item onSelect={onWhereUsed}>
          <SquareArrowOutUpRight aria-hidden="true" />
          {t('designer.dataTab.menu.whereUsed')}
        </Item>
      )}
      {showUsages && (
        <Item onSelect={onReplaceTag}>
          <ArrowRightLeft aria-hidden="true" />
          {t('designer.dataTab.menu.replaceTag')}
        </Item>
      )}
      {canEdit && (
        <>
          <MenuSeparator />
          <Item onSelect={onEdit}>
            <Pencil aria-hidden="true" />
            {t('designer.dataTab.menu.editInfo')}
          </Item>
          <MenuSeparator />
          <Item onSelect={onDelete} className="text-destructive focus:text-destructive">
            <Trash2 aria-hidden="true" />
            {t('designer.dataTab.menu.deleteTag')}
          </Item>
        </>
      )}
    </>
  )
}
