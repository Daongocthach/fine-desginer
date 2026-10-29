import { useTranslation } from 'react-i18next'
import { ChevronRight, ExternalLink } from 'lucide-react'
import { DynamicIcon, type IconName } from 'lucide-react/dynamic'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import { CONTROL_ICON_SET } from '../../constants/control-widgets.constants'
import { HMI_COLORS } from '../../constants/hmi-colors.constants'
import { useNavigationButtonState } from '../../hooks/useNavigationButtonState'
import type { WidgetComponentProps } from '../../types'
import { widgetText as text } from '../../utils/widget-values.utils'

export function NavigationButtonWidget({ widget, onNavigate, values, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomBorder = typeof config.borderColor === 'string'
  const hasCustomBg = typeof config.background === 'string'

  const iconName = text(config.icon)
  const IconComponent =
    iconName && CONTROL_ICON_SET.has(iconName as IconName) ? (
      <DynamicIcon
        name={iconName as IconName}
        size={typeof config.iconSize === 'number' ? config.iconSize : 18}
        className="shrink-0"
      />
    ) : null

  const contentAlign = config.contentAlign === 'start' ? 'justify-start px-3' : 'justify-center px-3'
  const { popup, targetScreenId, isActive, badgeText, onClick } = useNavigationButtonState({
    widget,
    onNavigate,
    values,
    runtime,
  })
  const activeBg = typeof config.activeBackground === 'string' ? config.activeBackground : HMI_COLORS.accent
  const activeColor = typeof config.activeTextColor === 'string' ? config.activeTextColor : '#ffffff'
  const isConfigured = Boolean(targetScreenId)

  return (
    <Button
      type="button"
      variant="ghost"
      className={cn(
        'flex h-full w-full items-center gap-2.5 rounded-xl border border-transparent py-0 text-sm font-medium transition shadow-xs active:scale-100 disabled:pointer-events-auto disabled:opacity-100',
        contentAlign,
        isActive
          ? 'text-hmi-surface hover:text-hmi-surface'
          : hasCustomBg
            ? 'text-inherit hover:bg-hmi-surface/10 hover:text-inherit'
            : 'text-hmi-text-secondary hover:bg-hmi-surface-muted hover:text-hmi-text-secondary',
        // The "no target yet" hint is a designer aid; runtime and previews stay clean.
        !isConfigured && !runtime && 'border-dashed border-hmi-border opacity-80 disabled:opacity-80',
        config.disabled === true && 'cursor-default opacity-50 disabled:opacity-50',
      )}
      style={{
        color: isActive ? activeColor : hasCustomTextColor ? text(config.textColor) : undefined,
        borderColor: hasCustomBorder ? text(config.borderColor) : undefined,
        background: isActive ? activeBg : hasCustomBg ? text(config.background) : undefined,
        fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
        fontWeight: typeof config.fontWeight === 'number' ? config.fontWeight : isActive ? 600 : undefined,
        gap: typeof config.iconGap === 'number' ? config.iconGap : undefined,
        boxShadow: isActive && config.activeGlow !== false ? `0 6px 16px -6px ${activeBg}` : undefined,
      }}
      aria-current={isActive && !popup ? 'page' : undefined}
      onClick={onClick}
      // At runtime an unwired button still takes the pick, so template menus respond in preview.
      disabled={config.disabled === true || ((popup || !runtime) && (!targetScreenId || !onNavigate))}
      title={!isConfigured ? t('widgets.navigation.unset', 'Chưa chọn màn hình đích') : undefined}
    >
      {IconComponent}
      <span className="truncate flex-1 text-left">
        {text(config.text, popup ? t('widgets.fallback.openPopup') : t('widgets.fallback.openScreen'))}
      </span>
      {badgeText && (
        <span
          className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-hmi-bad px-1.5 text-2xs font-bold text-hmi-surface shadow-xs"
          aria-label={t('widgets.navigation.badge', '{{badge}} cảnh báo', { badge: badgeText })}
        >
          {badgeText}
        </span>
      )}
      {config.showIcon === false ? null : popup ? (
        <ExternalLink size={15} className="shrink-0" />
      ) : (
        <ChevronRight size={15} className="shrink-0 opacity-60" />
      )}
    </Button>
  )
}
