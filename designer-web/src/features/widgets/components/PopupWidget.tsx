import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { WidgetComponentProps } from '../registry/widget-registry'

export default function PopupWidget({ widget, runtime, onClosePopup }: WidgetComponentProps) {
  const title = typeof widget.config.title === 'string' ? widget.config.title : widget.name || 'Popup'

  return (
    <section className="flex h-full w-full flex-col overflow-hidden bg-background text-foreground shadow-2xl">
      <header className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-border px-3">
        <strong className="truncate text-sm font-semibold">{title}</strong>
        {runtime && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="Đóng popup"
            title="Đóng popup"
            onClick={(event) => {
              event.stopPropagation()
              onClosePopup?.()
            }}
          >
            <X size={14} />
          </Button>
        )}
      </header>
      <div className="min-h-0 flex-1" />
    </section>
  )
}
