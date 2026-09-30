import { Globe2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { WidgetComponentProps } from '../registry/widget-registry'

export default function LanguageSelectorWidget({
  widget,
  runtime,
  locale,
  projectLanguages = [],
  onLocaleChange,
}: WidgetComponentProps) {
  const iconColor = typeof widget.config.color === 'string' ? widget.config.color : undefined
  const iconSize = typeof widget.config.iconSize === 'number' ? widget.config.iconSize : 22
  const canSelectLanguage = runtime && projectLanguages.length > 0 && Boolean(onLocaleChange)
  const button = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="h-full w-full rounded-md"
      aria-label="Chọn ngôn ngữ thiết kế"
      aria-disabled={!canSelectLanguage}
      title={canSelectLanguage ? 'Chọn ngôn ngữ' : 'Bật Simulator hoặc Preview để chọn ngôn ngữ'}
      onPointerDown={canSelectLanguage ? (event) => event.stopPropagation() : undefined}
    >
      <Globe2 aria-hidden="true" size={iconSize} style={{ color: iconColor }} />
    </Button>
  )

  if (!canSelectLanguage) return button

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side="bottom"
        sideOffset={6}
        className="z-[10000] min-w-40 rounded-md border-slate-200 bg-white p-1 text-slate-900"
        onPointerDown={(event) => event.stopPropagation()}
      >
        {projectLanguages.map((language) => (
          <DropdownMenuItem
            key={language.id || language.locale}
            className={`min-h-9 rounded-md text-sm text-slate-900 focus:bg-slate-100 focus:text-slate-900 ${
              language.locale === locale ? 'bg-slate-100 font-semibold' : ''
            }`}
            onSelect={() => onLocaleChange?.(language.locale)}
          >
            <span className="truncate">{language.displayName}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
