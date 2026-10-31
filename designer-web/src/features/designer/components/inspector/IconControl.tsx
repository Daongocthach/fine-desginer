import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import { DynamicIcon, iconNames, type IconName } from 'lucide-react/dynamic'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { IconPickerDialog } from '../IconPickerDialog'
import { PropRow } from './InspectorControls'
import { INSPECTOR_FIELD_CLASS } from './inspector-styles'

const ICON_NAMES = new Set<string>(iconNames)

/**
 * Lucide icon of a widget (button icon, panel title icon…): a preview of the
 * current icon that opens the icon picker, plus a button that removes it.
 * Replaces typing the icon name by hand.
 */
export function IconControl({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  /** `undefined` removes the icon. */
  onChange: (icon: string | undefined) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const known = value && ICON_NAMES.has(value) ? (value as IconName) : undefined
  return (
    <PropRow label={label}>
      <SimpleTooltip content={value || t('designer.properties.chooseIcon')}>
        <Button
          type="button"
          variant="outline"
          aria-label={label}
          onClick={() => setOpen(true)}
          className={cn(
            INSPECTOR_FIELD_CLASS,
            'min-w-0 flex-1 justify-start gap-2 px-2.5 font-normal shadow-none active:scale-100',
          )}
        >
          {known ? (
            <DynamicIcon name={known} size={14} aria-hidden="true" className="shrink-0 text-foreground" />
          ) : null}
          <span className={cn('truncate', value ? 'font-mono text-foreground' : 'text-muted-foreground')}>
            {value || t('designer.properties.chooseIcon')}
          </span>
        </Button>
      </SimpleTooltip>
      {value && (
        <SimpleTooltip content={t('designer.inspector.resetValue', { name: label })}>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onChange(undefined)}
            aria-label={t('designer.inspector.resetValue', { name: label })}
            className="h-8.5 w-8 shrink-0 text-muted-foreground"
          >
            <X size={13} />
          </Button>
        </SimpleTooltip>
      )}
      <IconPickerDialog
        open={open}
        onOpenChange={setOpen}
        source="lucide"
        mode="replace"
        current={value || undefined}
        onSelect={(selection) => {
          if (selection.iconSet === 'lucide') onChange(selection.icon)
          setOpen(false)
        }}
      />
    </PropRow>
  )
}
