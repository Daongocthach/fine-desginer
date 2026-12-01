import { Languages } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { useSvgPaint } from '@/common/utils/color-paint.utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import type { WidgetComponentProps } from '../types'

export function LanguageSelectorWidget({
  widget,
  runtime,
  locale,
  projectLanguages = [],
  onLocaleChange,
}: WidgetComponentProps) {
  const { t } = useTranslation()
  const iconColor = typeof widget.config.color === 'string' ? widget.config.color : undefined
  const iconPaint = useSvgPaint(iconColor, `lang-${widget.id}`)
  const iconSize = typeof widget.config.iconSize === 'number' ? widget.config.iconSize : 22
  const canSelectLanguage = runtime && projectLanguages.length > 0 && Boolean(onLocaleChange)
  const button = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="h-full w-full"
      aria-label={t('widgets.languageSelector.label')}
      aria-disabled={!canSelectLanguage}
      title={canSelectLanguage ? t('common.selectLanguage') : t('widgets.languageSelector.unavailable')}
      onPointerDown={canSelectLanguage ? (event) => event.stopPropagation() : undefined}
    >
      {iconPaint.defs && (
        <svg aria-hidden="true" width={0} height={0} className="pointer-events-none absolute">
          <defs>{iconPaint.defs}</defs>
        </svg>
      )}
      <Languages
        aria-hidden="true"
        size={iconSize}
        color={iconPaint.defs ? iconPaint.paint : undefined}
        style={iconPaint.defs ? undefined : { color: iconColor }}
      />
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
        className="min-w-40 rounded-md border-hmi-border-subtle bg-hmi-surface p-1 text-hmi-text"
        onPointerDown={(event) => event.stopPropagation()}
      >
        {projectLanguages.map((language) => (
          <DropdownMenuItem
            key={language.id || language.locale}
            className={`min-h-9 rounded-md text-sm text-hmi-text focus:bg-hmi-surface-muted focus:text-hmi-text ${
              language.locale === locale ? 'bg-hmi-surface-muted font-semibold' : ''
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
