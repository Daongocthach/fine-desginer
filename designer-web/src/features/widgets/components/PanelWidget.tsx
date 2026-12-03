import { cn } from '@/utils/cn'
import { isGradientPaint, paintToCss, useSvgPaint } from '@/common/utils/color-paint.utils'
import { useTranslation } from 'react-i18next'
import { DynamicIcon, type IconName } from 'lucide-react/dynamic'
import { Button } from '@/common/components/ui/button'
import type { WidgetComponentProps } from '../types'
import { widgetNumber as number, widgetText as text } from '../utils/widget-values.utils'
import { iconNameSet } from './dashboard-icons'

export function PanelWidget({ widget, onNavigate, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const hasCustomBg = typeof config.background === 'string'
  const hasCustomBorder = typeof config.borderColor === 'string'
  const hasCustomTitleColor = typeof config.titleColor === 'string'
  const hasCustomDivider = typeof config.dividerColor === 'string'

  const title = config.title ? String(config.title) : ''
  const titleIcon = text(config.titleIcon)
  const headerExtra = config.headerExtra !== undefined ? String(config.headerExtra) : ''
  const viewAll =
    typeof config.viewAll === 'object' && config.viewAll !== null ? (config.viewAll as { label?: string }) : null
  const viewAllLabel = viewAll?.label || ''
  const viewAllScreenId = text(config.viewAllScreenId)

  const titleFontSize = typeof config.titleFontSize === 'number' ? config.titleFontSize : undefined
  const iconSize = titleFontSize ? Math.round(titleFontSize * 1.15) : 16
  const titleIconColor = typeof config.titleIconColor === 'string' ? text(config.titleIconColor) : undefined
  const titleIconPaint = useSvgPaint(titleIconColor, `panel-icon-${widget.id}`)
  const TitleIconComponent =
    titleIcon && iconNameSet.has(titleIcon as IconName) ? (
      <>
        {titleIconPaint.defs && (
          <svg aria-hidden="true" width={0} height={0} className="pointer-events-none absolute">
            <defs>{titleIconPaint.defs}</defs>
          </svg>
        )}
        <DynamicIcon
          name={titleIcon as IconName}
          size={iconSize}
          color={titleIconPaint.defs ? titleIconPaint.paint : undefined}
          className="shrink-0"
          style={titleIconPaint.defs ? undefined : { color: titleIconColor }}
        />
      </>
    ) : null
  const extraIcon = text(config.headerExtraIcon)
  const ExtraIconComponent =
    extraIcon && iconNameSet.has(extraIcon as IconName) ? (
      <DynamicIcon name={extraIcon as IconName} size={14} className="shrink-0" />
    ) : null
  const viewAllColor = typeof config.viewAllColor === 'string' ? text(config.viewAllColor) : undefined
  const headerPadding = typeof config.headerPadding === 'number' ? config.headerPadding : undefined
  const panelTitleColor = hasCustomTitleColor ? text(config.titleColor) : undefined
  const isGradTitle = isGradientPaint(panelTitleColor)

  const handleViewAll = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (viewAllScreenId && onNavigate) {
      onNavigate(viewAllScreenId)
    }
  }

  const showHeader = Boolean(title || config.description || headerExtra || viewAllLabel)

  return (
    <div
      className={`h-full w-full overflow-hidden ${
        hasCustomBg ? '' : 'bg-hmi-surface '
      } ${hasCustomBorder ? '' : 'border border-hmi-border-subtle '}`}
      style={{ borderRadius: number(config.radius, 12) }}
    >
      {showHeader ? (
        <div
          className={`flex items-center justify-between border-b px-4 py-2.5 text-sm font-semibold ${
            hasCustomTitleColor ? '' : 'text-hmi-text '
          } ${hasCustomDivider ? '' : 'border-hmi-border-subtle '}`}
          style={{
            color: isGradTitle ? undefined : panelTitleColor,
            ...(hasCustomDivider ? paintToCss(text(config.dividerColor), 'border') : {}),
            fontSize: titleFontSize,
            fontWeight: typeof config.titleFontWeight === 'number' ? config.titleFontWeight : undefined,
            textTransform: config.titleUppercase === true ? 'uppercase' : undefined,
            letterSpacing: config.titleUppercase === true ? '0.01em' : undefined,
            padding:
              headerPadding !== undefined ? `${Math.round(headerPadding * 0.75)}px ${headerPadding}px` : undefined,
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            {TitleIconComponent}
            <div className="min-w-0">
              <span className="block truncate" style={isGradTitle ? paintToCss(panelTitleColor, 'text') : undefined}>
                {title}
              </span>
              {config.description ? (
                <p className="mt-0.5 truncate text-xs font-normal opacity-70">{String(config.description)}</p>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerExtra ? (
              <span
                className="flex items-center gap-1.5 text-xs font-normal normal-case text-hmi-text-muted"
                style={{
                  ...paintToCss(typeof config.headerExtraColor === 'string' ? text(config.headerExtraColor) : undefined, 'text'),
                  fontSize: titleFontSize ? Math.max(12, Math.round(titleFontSize * 0.8)) : undefined,
                }}
              >
                {ExtraIconComponent}
                {headerExtra}
              </span>
            ) : null}
            {viewAllLabel ? (
              runtime ? (
                viewAllScreenId && onNavigate ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={handleViewAll}
                    className="h-7 px-2 text-xs font-medium normal-case text-hmi-accent hover:bg-hmi-surface-muted hover:text-hmi-accent/80"
                    style={paintToCss(viewAllColor, 'text')}
                    aria-label={viewAllLabel}
                  >
                    {viewAllLabel}
                  </Button>
                ) : null
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  style={paintToCss(viewAllColor, 'text')}
                  className={cn(
                    'h-7 px-2 text-xs font-medium normal-case text-hmi-accent pointer-events-none',
                    !viewAllScreenId && 'underline decoration-dashed decoration-hmi-warn/70 underline-offset-4',
                  )}
                  title={!viewAllScreenId ? t('widgets.panel.viewAllUnset', 'Chưa chọn màn hình đích') : undefined}
                >
                  {viewAllLabel}
                </Button>
              )
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
