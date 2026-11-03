import { Bold, Italic, Strikethrough, Underline } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { PropRow } from '../InspectorControls'

/**
 * Italic / underline / strikethrough as one row of toggle buttons (like a
 * text editor toolbar) instead of a switch row each.
 */
export function TextDecorationToggles({
  bold,
  onBoldChange,
  italic,
  onItalicChange,
  underline,
  onUnderlineChange,
  strikethrough,
  onStrikethroughChange,
}: {
  bold?: boolean
  onBoldChange?: (value: boolean) => void
  italic: boolean
  onItalicChange: (value: boolean) => void
  underline?: boolean
  onUnderlineChange?: (value: boolean) => void
  strikethrough?: boolean
  onStrikethroughChange?: (value: boolean) => void
}) {
  const { t } = useTranslation()
  const items = [
    ...(onBoldChange
      ? [
          {
            key: 'bold',
            label: t('designer.properties.bold'),
            icon: Bold,
            value: Boolean(bold),
            onChange: onBoldChange,
          },
        ]
      : []),
    {
      key: 'italic',
      label: t('designer.inspector.fields.italic'),
      icon: Italic,
      value: italic,
      onChange: onItalicChange,
    },
    ...(onUnderlineChange
      ? [
          {
            key: 'underline',
            label: t('designer.inspector.fields.underline'),
            icon: Underline,
            value: Boolean(underline),
            onChange: onUnderlineChange,
          },
        ]
      : []),
    ...(onStrikethroughChange
      ? [
          {
            key: 'strike',
            label: t('designer.inspector.fields.strikethrough'),
            icon: Strikethrough,
            value: Boolean(strikethrough),
            onChange: onStrikethroughChange,
          },
        ]
      : []),
  ]
  const label = t('designer.inspector.fields.textStyle')
  return (
    <PropRow label={label}>
      <div role="group" aria-label={label} className="flex h-7 items-center gap-0.5 rounded-md bg-muted/60 p-0.5">
        {items.map(({ key, label: itemLabel, icon: Icon, value, onChange }) => (
          <SimpleTooltip key={key} content={itemLabel}>
            <Toggle
              aria-label={itemLabel}
              pressed={value}
              onPressedChange={onChange}
              className="h-6 w-8 min-w-0 px-0 text-muted-foreground shadow-none hover:bg-transparent hover:text-foreground data-[state=on]:bg-background data-[state=on]:text-primary data-[state=on]:shadow-xs data-[state=on]:hover:bg-background data-[state=on]:hover:text-primary"
            >
              <Icon size={13} aria-hidden="true" />
            </Toggle>
          </SimpleTooltip>
        ))}
      </div>
    </PropRow>
  )
}
