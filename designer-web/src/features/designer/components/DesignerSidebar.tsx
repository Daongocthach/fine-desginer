import { useCallback, useMemo, useState, type DragEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronRight, Component, LayoutGrid, PanelLeftClose, Search, Trash2, X } from 'lucide-react'
import { Button, buttonVariants } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { JsonEditorPanel, type JsonEditorPanelProps } from './JsonEditorPanel'
import { PaletteItemTile } from './PaletteItemTile'
import { PaletteCategoryChips } from './PaletteCategoryChips'
import { Blocks, DEFAULT_PALETTE } from '../constants/palette.constants'
import type { DesignerPaletteItem } from '../constants/palette.constants'
import { localizeWidgetDefaults } from '../utils/palette.utils'
import { usePaletteDrag } from '../hooks/usePaletteDrag'
export type { DesignerPaletteItem } from '../constants/palette.constants'

export type DesignerSidebarMode = 'widgets' | 'components' | 'json'

export interface PalettePointerDrop {
  id: number
  item: DesignerPaletteItem
  /** Drop point; omitted for a click, which inserts at the center of the view. */
  clientX?: number
  clientY?: number
}

export interface DesignerSidebarProps {
  /** The last successfully persisted JSON document. */
  jsonValue?: string
  /** Called by the JSON panel only after explicit Save & apply. */
  onJsonSave?: JsonEditorPanelProps['onSave']
  /** Override the built-in palette while keeping the same drag payload contract. */
  paletteItems?: readonly DesignerPaletteItem[]
  /** Called after the standard drag payload has been written to dataTransfer. */
  onWidgetDragStart?: (event: DragEvent<HTMLButtonElement>, item: DesignerPaletteItem) => void
  /** Optional shortcut for inserting a component without dragging. */
  onWidgetClick?: (item: DesignerPaletteItem) => void
  /** Saved project components, shown as "Components" above the categories. */
  symbolItems?: readonly DesignerPaletteItem[]
  /** Repeat-for-tags or delete of a saved component. */
  onSymbolAction?: (symbolId: string, action: 'repeat' | 'delete') => void
  /** Receives a completed touch or pen drag so the canvas can insert the widget. */
  onWidgetPointerDrop?: (item: DesignerPaletteItem, point: { clientX: number; clientY: number }) => void
  validateJson?: JsonEditorPanelProps['validate']
  activeMode?: DesignerSidebarMode
  defaultMode?: DesignerSidebarMode
  onModeChange?: (mode: DesignerSidebarMode) => void
  disabled?: boolean
  savingJson?: boolean
  selectedWidgetId?: string | null
  documentDirty?: boolean
  className?: string
  onClose?: () => void
  hideModeTabs?: boolean
}

/** Palette icon: the item's own icon, or a generic component icon for project symbols. */
function WidgetVisualPreview({ item }: { item: DesignerPaletteItem }) {
  const Icon = item.icon ?? (item.symbolId ? Component : Blocks)
  return <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
}

const WIDGET_PANEL_CLASS = 'flex min-h-0 flex-1 flex-col'

/** Widget list container: the tab panel of the "widgets" tab, or a plain block when the tab bar is hidden. */
function WidgetPanelRoot({ asTabPanel, children }: { asTabPanel: boolean; children: ReactNode }) {
  if (!asTabPanel) return <div className={WIDGET_PANEL_CLASS}>{children}</div>
  return (
    <TabsContent value="widgets" className={WIDGET_PANEL_CLASS}>
      {children}
    </TabsContent>
  )
}

export function DesignerSidebar({
  jsonValue,
  onJsonSave,
  paletteItems = DEFAULT_PALETTE,
  onWidgetDragStart,
  onWidgetClick,
  onWidgetPointerDrop,
  symbolItems,
  onSymbolAction,
  validateJson,
  activeMode,
  defaultMode = 'widgets',
  onModeChange,
  disabled = false,
  savingJson = false,
  selectedWidgetId,
  documentDirty = false,
  className,
  onClose,
  hideModeTabs = false,
}: DesignerSidebarProps) {
  const { t } = useTranslation()
  const [internalMode, setInternalMode] = useState<DesignerSidebarMode>(defaultMode)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null)
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(new Set())
  const { itemHandlers, dragGhostItem, dragGhostRef } = usePaletteDrag({
    disabled,
    onWidgetClick,
    onWidgetDragStart,
    onWidgetPointerDrop,
  })
  const mode = activeMode ?? internalMode
  const showWidgetPanel = mode === 'widgets' || mode === 'components' || !jsonValue || !onJsonSave

  const getCategoryLabel = useCallback(
    (category: string) => {
      const catKey = category.toLowerCase()
      switch (catKey) {
        case 'basic':
          return t('designer.palette.categoryBasic')
        case 'shapes':
          return t('designer.palette.categoryShapes')
        case 'layout':
          return t('designer.palette.categoryLayout')
        case 'controls':
          return t('designer.palette.categoryControls')
        case 'display':
          return t('designer.palette.categoryDisplay')
        case 'data':
          return t('designer.palette.categoryData')
        case 'industrial':
          return t('designer.palette.categoryIndustrial')
        case 'symbol':
          return t('designer.palette.categorySymbol')
        case 'components':
          return t('designer.palette.categoryComponents')
        case 'widgets':
          // Fallback group for palette items without a category.
          return t('designer.sidebar.widgets')
        default:
          return category
      }
    },
    [t],
  )

  const getWidgetLabel = (item: DesignerPaletteItem) => {
    if (item.symbolId) return item.label
    if (item.labelKey) return t(item.labelKey)
    return t(`designer.palette.items.${item.type}`, item.label)
  }

  const getWidgetDescription = useCallback(
    (item: DesignerPaletteItem) => (item.descriptionKey ? t(item.descriptionKey) : item.description),
    [t],
  )

  const groupedItems = useMemo(() => {
    const query = search.trim().toLowerCase()
    const filtered = paletteItems.filter((item) => {
      if (!query) return true
      const translatedLabel = item.labelKey ? t(item.labelKey) : t(`designer.palette.items.${item.type}`, item.label)
      const translatedCat = getCategoryLabel(item.category || '')
      return `${item.label} ${translatedLabel} ${item.type} ${item.category ?? ''} ${translatedCat} ${getWidgetDescription(item) ?? ''}`
        .toLowerCase()
        .includes(query)
    })

    const groups: Record<string, DesignerPaletteItem[]> = {}
    const components = (symbolItems ?? []).filter(
      (item) =>
        !query || `${item.label} ${item.category ?? ''} ${item.description ?? ''}`.toLowerCase().includes(query),
    )
    if (components.length) groups.components = components
    return filtered.reduce<Record<string, DesignerPaletteItem[]>>((result, item) => {
      const category = item.category || 'Widgets'
      ;(result[category] ||= []).push(item)
      return result
    }, groups)
  }, [getCategoryLabel, getWidgetDescription, paletteItems, search, symbolItems, t])

  const categories = useMemo(() => {
    const keys = symbolItems?.length ? ['components'] : []
    for (const item of paletteItems) {
      const category = item.category || 'Widgets'
      if (!keys.includes(category)) keys.push(category)
    }
    return keys
  }, [paletteItems, symbolItems])
  // A filter for a category that disappeared (e.g. the last project component was deleted) shows everything.
  const activeFilter = categoryFilter && categories.includes(categoryFilter) ? categoryFilter : null
  const visibleGroups = activeFilter
    ? Object.fromEntries(Object.entries(groupedItems).filter(([category]) => category === activeFilter))
    : groupedItems
  const totalCount = paletteItems.length + (symbolItems?.length ?? 0)

  const setMode = (nextMode: DesignerSidebarMode) => {
    setInternalMode(nextMode)
    onModeChange?.(nextMode)
  }

  const toggleCategory = (category: string) => {
    setCollapsedCategories((current) => {
      const next = new Set(current)
      if (next.has(category)) next.delete(category)
      else next.add(category)
      return next
    })
  }

  return (
    <aside
      className={cn(
        'flex h-full w-72 shrink-0 flex-col border-r border-border bg-card text-xs text-foreground',
        className,
      )}
    >
      {/* Single "widgets" tab; the JSON editor is reached through `activeMode`, not a tab. */}
      <Tabs value={showWidgetPanel ? 'widgets' : 'json'} className="min-h-0 flex-1">
        {!hideModeTabs && (
          <TabsList
            aria-label={t('designer.sidebar.modeTabsAria')}
            className="shrink-0 border-b border-border/80 bg-muted/70 px-1"
          >
            <TabsTrigger
              value="widgets"
              onClick={() => setMode('widgets')}
              className={cn(
                buttonVariants({ variant: 'ghost' }),
                'h-auto flex-1 gap-1.5 rounded-none border-b-2 py-2.5 text-xs font-semibold active:scale-100',
                mode === 'widgets' || mode === 'components'
                  ? 'border-primary bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary'
                  : 'border-transparent text-foreground/80 hover:bg-accent hover:text-foreground',
              )}
            >
              <Blocks size={14} aria-hidden="true" />
              {t('designer.sidebar.widgets')}
            </TabsTrigger>
            {onClose && (
              <SimpleTooltip content={t('designer.sidebar.collapseSidebar')}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={onClose}
                  aria-label={t('designer.sidebar.collapseSidebar')}
                  className="shrink-0 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <PanelLeftClose size={15} aria-hidden="true" />
                </Button>
              </SimpleTooltip>
            )}
          </TabsList>
        )}

        {showWidgetPanel ? (
          <WidgetPanelRoot asTabPanel={!hideModeTabs}>
            <div className="shrink-0">
              <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3">
                <Blocks size={15} className="shrink-0 text-primary" aria-hidden="true" />
                <h2 className="min-w-0 flex-1 truncate text-xs font-semibold uppercase tracking-wider text-foreground">
                  {t('designer.sidebar.widgetList')}
                </h2>
                <span className="shrink-0 font-mono text-2xs text-muted-foreground">
                  {t('designer.sidebar.paletteItemCount', { count: totalCount })}
                </span>
              </div>

              <div className="relative px-3 pt-3 pb-2.5">
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t('designer.sidebar.findWidgets')}
                  aria-label={t('designer.sidebar.findWidgets')}
                  startIcon={<Search size={14} />}
                  disabled={disabled}
                  className="pr-8"
                />
                {search && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => setSearch('')}
                    aria-label={t('designer.sidebar.clearSearch')}
                    className="absolute right-4 top-1/2 h-6 w-6 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X size={13} aria-hidden="true" />
                  </Button>
                )}
              </div>
              {!search && (
                <PaletteCategoryChips
                  categories={categories}
                  value={activeFilter}
                  onChange={setCategoryFilter}
                  getLabel={getCategoryLabel}
                />
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto border-t border-border pt-2 pb-4">
              {Object.keys(visibleGroups).length === 0 ? (
                <div className="rounded-lg border border-dashed border-border/90 p-6 text-center text-xs">
                  <p className="text-muted-foreground">{t('designer.sidebar.noWidgetFound')}</p>
                  {search && (
                    <Button
                      type="button"
                      variant="link"
                      onClick={() => setSearch('')}
                      className="mt-2 h-auto p-0 text-2xs font-medium"
                    >
                      {t('designer.sidebar.clearFilter')}
                    </Button>
                  )}
                </div>
              ) : (
                <div role="tree" aria-label={t('designer.sidebar.widgetsLabel')} className="space-y-3 px-2">
                  {Object.entries(visibleGroups).map(([category, items]) => {
                    const collapsed = !search && collapsedCategories.has(category)
                    return (
                      <section
                        key={category}
                        aria-label={getCategoryLabel(category)}
                        role="treeitem"
                        aria-expanded={!collapsed}
                        className="transition-colors"
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => toggleCategory(category)}
                          className="h-7 w-full justify-start gap-1 px-1 text-left font-normal hover:bg-transparent hover:text-foreground active:scale-100"
                        >
                          <span className="flex size-4 items-center justify-center text-muted-foreground">
                            {collapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-2xs font-semibold uppercase tracking-wider text-foreground/70">
                            {getCategoryLabel(category)}
                          </span>
                          <span className="ml-auto pr-1 text-2xs font-medium tabular-nums text-muted-foreground">
                            {items.length}
                          </span>
                        </Button>

                        {!collapsed && (
                          <div role="group" className="mt-1 grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1.5 px-1">
                            {items.map((item) => {
                              const localizedLabel = getWidgetLabel(item)
                              const localizedItem = item.symbolId
                                ? item
                                : {
                                    ...item,
                                    label: localizedLabel,
                                    defaultConfig: localizeWidgetDefaults(
                                      item.type,
                                      item.defaultConfig,
                                      t,
                                      item.paletteId,
                                    ),
                                  }
                              const symbolId = item.symbolId
                              return (
                                <div
                                  key={symbolId ?? item.paletteId ?? item.type}
                                  className="group/item relative min-w-0"
                                >
                                  <SimpleTooltip
                                    content={
                                      getWidgetDescription(item) ||
                                      t('designer.sidebar.dragWidgetHint', { label: localizedLabel })
                                    }
                                  >
                                    <PaletteItemTile
                                      preview={<WidgetVisualPreview item={item} />}
                                      label={localizedLabel}
                                      disabled={disabled}
                                      {...itemHandlers(localizedItem)}
                                    />
                                  </SimpleTooltip>

                                  {symbolId && onSymbolAction && (
                                    <div className="absolute right-0.5 top-0.5 hidden items-center gap-0.5 rounded-md bg-card/90 group-hover/item:flex group-focus-within/item:flex">
                                      <SimpleTooltip content={t('designer.tagArray.open')}>
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="icon-xs"
                                          className="h-5 w-5"
                                          aria-label={t('designer.tagArray.openFor', { name: item.label })}
                                          onClick={() => onSymbolAction(symbolId, 'repeat')}
                                        >
                                          <LayoutGrid size={11} />
                                        </Button>
                                      </SimpleTooltip>
                                      <SimpleTooltip content={t('designer.symbols.delete')}>
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="icon-xs"
                                          className="h-5 w-5 text-muted-foreground hover:text-destructive"
                                          aria-label={t('designer.symbols.deleteNamed', { name: item.label })}
                                          onClick={() => onSymbolAction(symbolId, 'delete')}
                                        >
                                          <Trash2 size={11} />
                                        </Button>
                                      </SimpleTooltip>
                                    </div>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </section>
                    )
                  })}
                </div>
              )}
            </div>
            <div className="flex h-9 shrink-0 items-center gap-2 border-t border-border px-3 pb-[env(safe-area-inset-bottom,0px)] text-2xs text-muted-foreground">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-muted-foreground/60" />
              {t('designer.sidebar.dragToCanvasHint')}
            </div>
          </WidgetPanelRoot>
        ) : (
          <JsonEditorPanel
            value={jsonValue}
            focusWidgetId={selectedWidgetId}
            documentDirty={documentDirty}
            onSave={onJsonSave}
            validate={validateJson}
            disabled={disabled}
            saving={savingJson}
          />
        )}
      </Tabs>
      {dragGhostItem &&
        createPortal(
          <div
            ref={dragGhostRef}
            aria-hidden="true"
            className="pointer-events-none fixed left-0 top-0 z-[200] flex items-center gap-1.5 rounded-md border border-info/30 bg-card px-2.5 py-1.5 text-2xs font-medium text-foreground shadow-lg will-change-transform"
          >
            <span className="flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden text-foreground/80">
              <WidgetVisualPreview item={dragGhostItem} />
            </span>
            <span className="whitespace-nowrap">{dragGhostItem.label}</span>
          </div>,
          document.body,
        )}
    </aside>
  )
}
