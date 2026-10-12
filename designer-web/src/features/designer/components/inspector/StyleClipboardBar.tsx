import { ClipboardPaste, Copy } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import { copiedStyle, copyStyle, useHasCopiedStyle } from '../../utils/style-clipboard.utils'

/** Copies the look (frame and text style) of the selected widget and pastes it onto another one. */
export function StyleClipboardBar({
  widget,
  onConfigChange,
}: {
  widget: DesignerWidget
  onConfigChange: (patch: WidgetConfig) => void
}) {
  const { t } = useTranslation()
  const hasCopied = useHasCopiedStyle()
  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 gap-1.5 px-2 text-[11px] text-muted-foreground"
        onClick={() => copyStyle(widget.config)}
      >
        <Copy size={12} aria-hidden="true" />
        {t('designer.inspector.fields.copyStyle')}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 gap-1.5 px-2 text-[11px] text-muted-foreground"
        disabled={!hasCopied}
        onClick={() => {
          const style = copiedStyle()
          if (style) onConfigChange(style)
        }}
      >
        <ClipboardPaste size={12} aria-hidden="true" />
        {t('designer.inspector.fields.pasteStyle')}
      </Button>
    </div>
  )
}
