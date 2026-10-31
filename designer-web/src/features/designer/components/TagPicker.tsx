import { memo, useId, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { TriangleAlert, X } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { useOptionalDesignerStore } from '../stores/designer.store'
import type { TagOption } from '../utils/tag-picker.utils'
import { TagManagerDialog } from './TagManagerDialog'

export interface TagPickerProps {
  /** Falls back to the project of the open designer when omitted. */
  projectId?: string
  tags: readonly TagOption[]
  value?: string
  onChange: (tagId: string) => void
  onClear?: () => void
  label?: string
  placeholder?: string
  disabled?: boolean
  className?: string
  /** Custom trigger (e.g. an "Add" button) in place of the field; it opens the same popup. */
  trigger?: ReactNode
  /** Accessible name of the field trigger when no visible `label` is shown. */
  ariaLabel?: string
  /** False when `tags` is a filtered list, so a value outside it is not shown as a deleted tag. */
  flagMissing?: boolean
}

/** Picks a tag through the project's tag manager popup, the same one used for every binding. */
export const TagPicker = memo(function TagPicker({
  projectId: projectIdProp,
  tags,
  value,
  onChange,
  onClear,
  label,
  placeholder,
  disabled = false,
  className,
  trigger,
  ariaLabel,
  flagMissing = true,
}: TagPickerProps) {
  const { t } = useTranslation()
  const storeProjectId = useOptionalDesignerStore((state) => state.screen?.projectId)
  const projectId = projectIdProp ?? storeProjectId
  const labelId = useId()
  const [open, setOpen] = useState(false)
  const selected = tags.find((tag) => tag.id === value)
  // A value missing from a non-empty list names a deleted tag.
  const missing = flagMissing && Boolean(value && !selected && tags.length > 0)
  const unavailable = disabled || !projectId
  const openPopup = () => {
    if (!unavailable) setOpen(true)
  }

  return (
    <div className={className}>
      {label && (
        <span id={labelId} className="mb-1 block text-3xs text-muted-foreground">
          {label}
        </span>
      )}
      {trigger ? (
        <span onClick={openPopup}>{trigger}</span>
      ) : (
        <SimpleTooltip
          content={
            selected
              ? `${selected.name}${selected.address ? ` · ${selected.address}` : ''}`
              : missing
                ? value
                : undefined
          }
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              'h-8 w-full justify-between gap-2 text-xs',
              missing && 'border-destructive/60 text-destructive hover:text-destructive',
            )}
            disabled={unavailable}
            aria-labelledby={label ? labelId : undefined}
            aria-label={label ? undefined : ariaLabel}
            aria-invalid={missing || undefined}
            onClick={openPopup}
          >
            <span className="flex min-w-0 items-center gap-1 truncate">
              {missing && <TriangleAlert size={12} className="shrink-0" aria-hidden="true" />}
              <span className="truncate">
                {missing
                  ? t('designer.problems.missingTag')
                  : (selected?.name ?? value ?? placeholder ?? t('designer.properties.bindingTag'))}
              </span>
            </span>
            <span className="shrink-0 text-primary">{t(value ? 'tagManager.change' : 'tagManager.attach')}</span>
          </Button>
        </SimpleTooltip>
      )}
      {onClear && value && (
        <SimpleTooltip content={t('designer.properties.unbindTag')}>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onClear}
            disabled={disabled}
            aria-label={t('designer.properties.unbindTag')}
            className="ml-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <X size={12} />
          </Button>
        </SimpleTooltip>
      )}
      {projectId && (
        <TagManagerDialog
          projectId={projectId}
          open={open}
          onOpenChange={setOpen}
          attachedTagIds={value ? [value] : []}
          onPickTag={(tag) => {
            onChange(tag.id)
            setOpen(false)
          }}
        />
      )}
    </div>
  )
})
