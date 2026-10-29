import { Italic, Strikethrough, Underline } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import { PropRow } from '../InspectorControls'

/**
 * Italic / underline / strikethrough as one row of toggle buttons (like a
 * text editor toolbar) instead of a switch row each.
 */
export function TextDecorationToggles({
  italic,
  onItalicChange,
  underline,
  onUnderlineChange,
  strikethrough,
  onStrikethroughChange,
}: {
  italic: boolean
  onItalicChange: (value: boolean) => void
  underline?: boolean
  onUnderlineChange?: (value: boolean) => void
  strikethrough?: boolean
  onStrikethroughChange?: (value: boolean) => void
}) {
  const { t } = useTranslation()
  const items = [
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
          <Button
            key={key}
            type="button"
            variant="ghost"
            aria-label={itemLabel}
            aria-pressed={value}
            title={itemLabel}
            onClick={() => onChange(!value)}
            className={cn(
              'h-6 w-8 px-0 shadow-none active:scale-100',
              value
                ? 'bg-background text-primary shadow-xs hover:bg-background hover:text-primary'
                : 'text-muted-foreground hover:bg-transparent hover:text-foreground',
            )}
          >
            <Icon size={13} aria-hidden="true" />
          </Button>
        ))}
      </div>
    </PropRow>
  )
}
