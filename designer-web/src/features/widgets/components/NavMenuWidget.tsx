import { useMemo, useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react'
import { DynamicIcon, iconNames, type IconName } from 'lucide-react/dynamic'
import { Button } from '@/common/components/ui/button'
import { isGradientPaint, paintFallbackColor, paintToCss, useSvgPaint } from '@/common/utils/color-paint.utils'
import { cn } from '@/utils/cn'
import { useNavigationSelection } from '../hooks/useNavigationSelection'
import {
  isNavMenuItemOpen,
  navMenuActivePath,
  navMenuConfigOf,
  navMenuItemState,
  navMenuOpenSections,
  type NavMenuConfig,
  type NavMenuItem,
} from '../utils/nav-menu.utils'
import type { WidgetComponentProps } from '../types'

const ICON_NAMES = new Set<string>(iconNames)

interface MenuContext {
  config: NavMenuConfig
  activePath: readonly string[]
  toggled: Readonly<Record<string, boolean>>
  /** Clicks open screens (runtime and preview with navigation). */
  interactive: boolean
  onItemClick: (item: NavMenuItem, open: boolean) => void
}

function Marker({ text, lit, config }: { text: string; lit: boolean; config: NavMenuConfig }) {
  const markerColor = lit ? config.activeMarkerColor : config.markerColor
  const isGradText = isGradientPaint(markerColor)
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center font-mono leading-none"
      style={{
        width: config.markerSize,
        height: config.markerSize,
        borderRadius: config.markerRadius,
        fontSize: config.markerFontSize,
        fontWeight: 800,
        background: lit ? (config.activeMarkerBackground ?? config.activeIndicatorColor) : config.markerBackground,
        color: isGradText ? undefined : markerColor,
      }}
    >
      {isGradText ? <span style={paintToCss(markerColor, 'text')}>{text}</span> : text}
    </span>
  )
}

function ItemRow({ item, open, ctx }: { item: NavMenuItem; open: boolean; ctx: MenuContext }) {
  const { config } = ctx
  const state = navMenuItemState(item.id, ctx.activePath)
  const lit = state === 'current' || (state === 'parent' && config.highlightParents)
  const clickable = ctx.interactive && !item.disabled
  const color = lit ? config.activeTextColor : config.textColor
  const isGradText = isGradientPaint(color)
  const iconColor = lit ? (config.activeIconColor ?? config.activeTextColor) : (config.iconColor ?? config.textColor)
  const iconPaint = useSvgPaint(iconColor, `nav-icon-${item.id}`)
  const style: CSSProperties = {
    height: config.itemHeight,
    borderRadius: config.radius,
    paddingLeft: config.paddingX,
    paddingRight: config.paddingX,
    gap: config.iconGap,
    color: isGradText ? paintFallbackColor(color) : color,
    fontSize: config.fontSize,
    fontWeight: config.fontWeight,
    fontFamily: config.fontFamily,
    background: lit ? config.activeBackground : undefined,
    opacity: item.disabled ? config.disabledOpacity : undefined,
    ['--nav-menu-hover' as string]: config.hoverBackground,
  }
  const icon = item.icon && ICON_NAMES.has(item.icon) ? (item.icon as IconName) : undefined
  const showChevron = item.children.length > 0 && item.expand !== 'always' && item.childrenDisplay === 'nested'
  return (
    <Button
      type="button"
      variant="ghost"
      data-nav-menu-item={item.id}
      data-state={state}
      aria-current={state === 'current' ? 'page' : undefined}
      aria-expanded={item.children.length ? open : undefined}
      aria-disabled={item.disabled || undefined}
      tabIndex={clickable ? undefined : -1}
      onClick={() => clickable && ctx.onItemClick(item, open)}
      className={cn(
        // Sizes, colors and radius come from the menu config (inline style).
        'relative flex h-auto w-full shrink-0 items-center justify-start p-0 text-left leading-tight shadow-none transition-colors active:scale-100',
        clickable ? 'cursor-pointer' : 'cursor-default',
        !lit && clickable
          ? 'hover:[background:var(--nav-menu-hover)] active:[background:var(--nav-menu-hover)]'
          : 'hover:bg-transparent active:bg-transparent',
      )}
      style={style}
    >
      {lit && config.indicatorWidth > 0 && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0"
          style={{ width: config.indicatorWidth, background: config.activeIndicatorColor }}
        />
      )}
      {item.marker ? (
        <Marker text={item.marker} lit={lit} config={config} />
      ) : (
        icon && (
          <>
            {iconPaint.defs && (
              <svg aria-hidden="true" width={0} height={0} className="pointer-events-none absolute">
                <defs>{iconPaint.defs}</defs>
              </svg>
            )}
            <DynamicIcon
              name={icon}
              size={config.iconSize}
              color={iconPaint.paint}
              aria-hidden="true"
              className="shrink-0"
            />
          </>
        )
      )}
      <span className="min-w-0 flex-1 truncate" style={isGradText ? paintToCss(color, 'text') : undefined}>
        {item.label}
      </span>
      {item.tag && (
        <span className="shrink-0 tracking-wide" style={{ fontSize: config.tagFontSize }}>
          {item.tag}
        </span>
      )}
      {showChevron && (
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={cn('shrink-0 opacity-60 transition-transform', !open && '-rotate-90')}
        />
      )}
    </Button>
  )
}

function Divider({ config }: { config: NavMenuConfig }) {
  return (
    <div
      role="separator"
      className="mx-1 h-px shrink-0"
      style={{ background: config.dividerColor, marginTop: config.dividerSpacing, marginBottom: config.dividerSpacing }}
    />
  )
}

/**
 * One level of items. Nested children are drawn indented under their item;
 * children of open `section` items follow their top item as flat blocks.
 */
function ItemList({ items, ctx, top = false }: { items: readonly NavMenuItem[]; ctx: MenuContext; top?: boolean }) {
  const { config } = ctx
  return (
    <ul className="flex flex-col" style={{ gap: config.itemGap }}>
      {items.map((item) => {
        const open = isNavMenuItemOpen(item, ctx.activePath, ctx.toggled)
        const sections = top ? navMenuOpenSections(item, ctx.activePath, ctx.toggled) : []
        return (
          <li key={item.id} className="flex flex-col" style={{ gap: config.itemGap }}>
            {item.dividerBefore && <Divider config={config} />}
            <ItemRow item={item} open={open} ctx={ctx} />
            {open && item.childrenDisplay === 'nested' && (
              <div className="relative" style={{ paddingLeft: config.indent }}>
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 w-px"
                  style={{ left: Math.max(0, config.paddingX + 3), background: config.guideColor }}
                />
                <ItemList items={item.children} ctx={ctx} />
              </div>
            )}
            {sections.map((section) => (
              <div key={`section-${section.id}`} data-nav-menu-section={section.id}>
                <ItemList items={section.children} ctx={ctx} />
              </div>
            ))}
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Vertical navigation menu: the item targeting the shown screen (runtime,
 * preview, master underlay in the designer; else `previewScreenId`) is the
 * current one, with its parents highlighted and their branches open.
 */
export function NavMenuWidget({ widget, onNavigate, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const navigation = useNavigationSelection()
  const config = useMemo(() => navMenuConfigOf(widget.config), [widget.config])
  const screenId = navigation?.screenId ?? config.previewScreenId
  const activePath = useMemo(() => navMenuActivePath(config.items, screenId), [config.items, screenId])
  // Branches the user opened or closed; reset when the shown screen changes.
  const [toggle, setToggle] = useState<{ screenId?: string; items: Record<string, boolean> }>({ items: {} })
  const toggled = toggle.screenId === screenId ? toggle.items : {}
  const interactive = runtime === true

  const onItemClick = (item: NavMenuItem, open: boolean) => {
    if (!interactive) return
    if (item.targetScreenId && onNavigate) {
      if (item.targetScreenId !== screenId) onNavigate(item.targetScreenId)
      return
    }
    if (item.children.length) setToggle({ screenId, items: { ...toggled, [item.id]: !open } })
  }

  if (!config.items.length) {
    if (runtime) return null
    return (
      <div
        role="status"
        className="grid h-full w-full place-items-center p-2 text-center text-xs text-muted-foreground"
      >
        {t('widgets.navMenu.empty')}
      </div>
    )
  }

  return (
    <nav
      aria-label={widget.name || t('widgets.navMenu.label')}
      className="h-full w-full overflow-y-auto overflow-x-hidden"
    >
      <ItemList top items={config.items} ctx={{ config, activePath, toggled, interactive, onItemClick }} />
    </nav>
  )
}
