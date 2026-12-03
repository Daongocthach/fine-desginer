import { Check, Trash2, Undo2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { Tag } from '@/features/tags/types'

interface ModbusTagRowActionsProps {
  rowKey: string
  tag: Tag | null
  name: string
  isDraft: boolean
  isDirty: boolean
  unsaved: boolean
  pending: boolean
  onSubmit: () => void
  onRevert: () => void
  onRemoveDraft: (rowKey: string) => void
  onDelete: (tag: Tag) => void
}

/** Save / cancel / revert / delete buttons of one tag row. */
export function ModbusTagRowActions({
  rowKey,
  tag,
  name,
  isDraft,
  isDirty,
  unsaved,
  pending,
  onSubmit,
  onRevert,
  onRemoveDraft,
  onDelete,
}: ModbusTagRowActionsProps) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center justify-end gap-0.5 pt-0.5">
      {unsaved && (
        <SimpleTooltip content={t('common.save')}>
          <Button
            type="button"
            size="icon-xs"
            onClick={() => onSubmit()}
            disabled={pending}
            aria-label={isDraft ? t('modbus.manager.saveNewRow') : t('modbus.manager.saveRow', { name })}
          >
            <Check className="size-3.5" aria-hidden="true" />
          </Button>
        </SimpleTooltip>
      )}
      {isDraft ? (
        <SimpleTooltip content={t('common.cancel')}>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onRemoveDraft(rowKey)}
            disabled={pending}
            aria-label={t('modbus.manager.removeNewRow')}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" aria-hidden="true" />
          </Button>
        </SimpleTooltip>
      ) : isDirty ? (
        <SimpleTooltip content={t('modbus.manager.revert')}>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onRevert}
            disabled={pending}
            aria-label={t('modbus.manager.revertRow', { name })}
            className="text-muted-foreground hover:text-foreground"
          >
            <Undo2 className="size-3.5" aria-hidden="true" />
          </Button>
        </SimpleTooltip>
      ) : (
        tag && (
          <SimpleTooltip content={t('common.delete')}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('modbus.manager.deleteTag', { name: tag.name })}
              onClick={() => onDelete(tag)}
              className="text-muted-foreground transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-destructive/10 hover:text-destructive [@media(hover:hover)]:opacity-0"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </Button>
          </SimpleTooltip>
        )
      )}
    </div>
  )
}
