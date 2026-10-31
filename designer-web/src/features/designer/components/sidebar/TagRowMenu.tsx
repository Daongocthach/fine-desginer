import { useTranslation } from 'react-i18next'
import { BellRing, Copy, ListTree, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'

interface TagRowMenuProps {
  name: string
  isVariable: boolean
  canEdit: boolean
  /** Hidden while picking: the usages dialog picks tags through the tag manager itself. */
  showUsages: boolean
  onMonitor: () => void
  onShowUsages: () => void
  onCopySnippet: () => void
  onEdit: () => void
  onDelete: () => void
}

/** Actions of one tag row (the tag manager has no details panel). */
export function TagRowMenu({
  name,
  isVariable,
  canEdit,
  showUsages,
  onMonitor,
  onShowUsages,
  onCopySnippet,
  onEdit,
  onDelete,
}: TagRowMenuProps) {
  const { t } = useTranslation()
  return (
    <DropdownMenu modal={false}>
      <SimpleTooltip content={t('designer.dataTab.tagActions', { name })}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="text-muted-foreground hover:text-foreground"
            aria-label={t('designer.dataTab.tagActions', { name })}
          >
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
      </SimpleTooltip>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onMonitor}>
          <BellRing aria-hidden="true" />
          {t('monitoring.tagDialog.open')}
        </DropdownMenuItem>
        {showUsages && (
          <DropdownMenuItem onSelect={onShowUsages}>
            <ListTree aria-hidden="true" />
            {t('designer.tagUsages.whereUsed')}
          </DropdownMenuItem>
        )}
        {isVariable && (
          <DropdownMenuItem onSelect={onCopySnippet}>
            <Copy aria-hidden="true" />
            {t('variables.copySnippet')}
          </DropdownMenuItem>
        )}
        {canEdit && (
          <>
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil aria-hidden="true" />
              {isVariable ? t('variables.edit') : t('designer.dataTab.renameTag')}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onDelete} className="text-destructive focus:text-destructive">
              <Trash2 aria-hidden="true" />
              {t('designer.dataTab.deleteTag')}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
