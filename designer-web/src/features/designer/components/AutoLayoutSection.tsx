import { useTranslation } from 'react-i18next'
import { Input } from '@/common/components/ui/input'
import { NumberInput } from '@/common/components/ui/number-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Switch } from '@/common/components/ui/switch'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import type { AutoLayoutConfig, AutoLayoutPadding, LayoutItemConfig, LayoutSizeMode } from '../types/auto-layout.types'
import {
  effectiveSizeMode,
  parseTrackList,
  readAutoLayout,
  readLayoutItem,
  resolvePadding,
} from '../utils/auto-layout.utils'
import { isContainer } from '../utils/widget-arrange.utils'

interface AutoLayoutSectionProps {
  widget: DesignerWidget
  widgets: readonly DesignerWidget[]
  onConfigChange: (patch: WidgetConfig) => void
}

const PADDING_SIDES = ['top', 'right', 'bottom', 'left'] as const

/**
 * Auto layout of a container (flex/grid, gap, padding, alignment) and the
 * sizing of the widget inside its parent (fixed/fill, min size, grid span).
 */
export function AutoLayoutSection({ widget, widgets, onConfigChange }: AutoLayoutSectionProps) {
  const { t } = useTranslation()
  const container = isContainer(widget)
  const layout = readAutoLayout(widget.config)
  const parent = widget.parentWidgetId ? widgets.find((item) => item.id === widget.parentWidgetId) : undefined
  const parentLayout = parent ? readAutoLayout(parent.config) : null
  const item = readLayoutItem(widget.config)
  const showItem = Boolean(parentLayout) || Boolean(widget.config.layoutItem) || container
  if (!container && !showItem) return null

  const setLayout = (patch: Partial<AutoLayoutConfig>) => {
    if (!layout) return
    onConfigChange({ autoLayout: { ...layout, ...patch } })
  }

  const setMode = (mode: string) => {
    if (mode === 'none') {
      onConfigChange({ autoLayout: null })
      return
    }
    const base = { gap: layout?.gap ?? 12, padding: layout?.padding ?? 12, align: layout?.align ?? 'start' }
    onConfigChange({
      autoLayout:
        mode === 'grid'
          ? {
              mode: 'grid',
              columns: layout?.columns ?? ['1fr', '1fr'],
              ...(layout?.rows ? { rows: layout.rows } : {}),
              ...base,
            }
          : {
              mode: 'flex',
              direction: layout?.direction ?? 'row',
              wrap: layout?.wrap ?? false,
              justify: layout?.justify ?? 'start',
              ...base,
            },
    })
  }

  const padding = resolvePadding(layout?.padding)
  const setPadding = (side: keyof AutoLayoutPadding, value: number) =>
    setLayout({ padding: { ...padding, [side]: Math.max(0, value) } })

  const setItem = (patch: Partial<LayoutItemConfig>) => {
    const next: Record<string, unknown> = { ...item, ...patch }
    for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]
    onConfigChange({ layoutItem: next })
  }

  const commitTracks = (field: 'columns' | 'rows', value: string) => {
    const tracks = parseTrackList(value)
    if (field === 'columns') setLayout({ columns: tracks.length ? tracks : ['1fr'] })
    else setLayout({ rows: tracks.length ? tracks : undefined })
  }

  const sizeSelect = (axis: 'width' | 'height') => (
    <Select
      value={effectiveSizeMode(item, parentLayout, axis)}
      onValueChange={(value) => setItem({ [axis]: value as LayoutSizeMode })}
    >
      <SelectTrigger
        label={axis === 'width' ? t('designer.autoLayout.widthMode') : t('designer.autoLayout.heightMode')}
        className="h-8 text-xs"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="text-xs">
        <SelectItem value="fixed">{t('designer.autoLayout.sizeFixed')}</SelectItem>
        <SelectItem value="fill">{t('designer.autoLayout.sizeFill')}</SelectItem>
      </SelectContent>
    </Select>
  )

  return (
    <>
      {container && (
        <section className="space-y-3">
          <h3 className="border-b border-slate-200 pb-2 font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-200">
            {t('designer.autoLayout.title')}
          </h3>
          <Select value={layout?.mode ?? 'none'} onValueChange={setMode}>
            <SelectTrigger label={t('designer.autoLayout.mode')} className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="text-xs">
              <SelectItem value="none">{t('designer.autoLayout.modeNone')}</SelectItem>
              <SelectItem value="flex">{t('designer.autoLayout.modeFlex')}</SelectItem>
              <SelectItem value="grid">{t('designer.autoLayout.modeGrid')}</SelectItem>
            </SelectContent>
          </Select>
          {layout ? (
            <>
              {layout.mode === 'flex' ? (
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    value={layout.direction ?? 'row'}
                    onValueChange={(direction) => setLayout({ direction: direction === 'column' ? 'column' : 'row' })}
                  >
                    <SelectTrigger label={t('designer.autoLayout.direction')} className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="text-xs">
                      <SelectItem value="row">{t('designer.autoLayout.directionRow')}</SelectItem>
                      <SelectItem value="column">{t('designer.autoLayout.directionColumn')}</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select
                    value={layout.justify ?? 'start'}
                    onValueChange={(justify) => setLayout({ justify: justify as AutoLayoutConfig['justify'] })}
                  >
                    <SelectTrigger label={t('designer.autoLayout.justify')} className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="text-xs">
                      <SelectItem value="start">{t('designer.autoLayout.alignStart')}</SelectItem>
                      <SelectItem value="center">{t('designer.autoLayout.alignCenter')}</SelectItem>
                      <SelectItem value="end">{t('designer.autoLayout.alignEnd')}</SelectItem>
                      <SelectItem value="between">{t('designer.autoLayout.justifyBetween')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <>
                  <Input
                    key={`columns:${(layout.columns ?? []).join(' ')}`}
                    label={t('designer.autoLayout.columns')}
                    hint={t('designer.autoLayout.tracksHint')}
                    defaultValue={(layout.columns ?? ['1fr']).join(' ')}
                    onBlur={(event) => commitTracks('columns', event.target.value)}
                    onKeyDown={(event) => event.key === 'Enter' && commitTracks('columns', event.currentTarget.value)}
                    className="h-8 font-mono text-xs"
                  />
                  <Input
                    key={`rows:${(layout.rows ?? []).join(' ')}`}
                    label={t('designer.autoLayout.rows')}
                    hint={t('designer.autoLayout.rowsHint')}
                    defaultValue={(layout.rows ?? []).join(' ')}
                    onBlur={(event) => commitTracks('rows', event.target.value)}
                    onKeyDown={(event) => event.key === 'Enter' && commitTracks('rows', event.currentTarget.value)}
                    className="h-8 font-mono text-xs"
                  />
                </>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Select
                  value={layout.align ?? 'start'}
                  onValueChange={(align) => setLayout({ align: align as AutoLayoutConfig['align'] })}
                >
                  <SelectTrigger label={t('designer.autoLayout.align')} className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    <SelectItem value="start">{t('designer.autoLayout.alignStart')}</SelectItem>
                    <SelectItem value="center">{t('designer.autoLayout.alignCenter')}</SelectItem>
                    <SelectItem value="end">{t('designer.autoLayout.alignEnd')}</SelectItem>
                    <SelectItem value="stretch">{t('designer.autoLayout.alignStretch')}</SelectItem>
                  </SelectContent>
                </Select>
                <NumberInput
                  label={t('designer.autoLayout.gap')}
                  min={0}
                  unit="px"
                  value={layout.gap ?? 0}
                  onValueChange={(gap) => setLayout({ gap: Math.max(0, gap) })}
                />
              </div>
              {layout.mode === 'flex' && (
                <label className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300">
                  <span>{t('designer.autoLayout.wrap')}</span>
                  <Switch
                    checked={layout.wrap === true}
                    onCheckedChange={(wrap) => setLayout({ wrap })}
                    aria-label={t('designer.autoLayout.wrap')}
                  />
                </label>
              )}
              <div className="grid grid-cols-4 gap-2">
                {PADDING_SIDES.map((side) => (
                  <NumberInput
                    key={side}
                    label={t(`designer.autoLayout.padding.${side}`)}
                    min={0}
                    value={padding[side]}
                    onValueChange={(value) => setPadding(side, value)}
                  />
                ))}
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">{t('designer.autoLayout.noneHint')}</p>
          )}
        </section>
      )}
      {showItem && (
        <section className="space-y-3">
          <h3 className="border-b border-slate-200 pb-2 font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-200">
            {t('designer.autoLayout.itemTitle')}
          </h3>
          <p className="text-xs text-muted-foreground">
            {parentLayout ? t('designer.autoLayout.itemHintFlow') : t('designer.autoLayout.itemHintFree')}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {sizeSelect('width')}
            {sizeSelect('height')}
            <NumberInput
              label={t('designer.autoLayout.minWidth')}
              min={0}
              unit="px"
              value={item.minWidth ?? 0}
              onValueChange={(value) => setItem({ minWidth: value > 0 ? value : undefined })}
            />
            <NumberInput
              label={t('designer.autoLayout.minHeight')}
              min={0}
              unit="px"
              value={item.minHeight ?? 0}
              onValueChange={(value) => setItem({ minHeight: value > 0 ? value : undefined })}
            />
            {parentLayout?.mode === 'grid' && (
              <>
                <NumberInput
                  label={t('designer.autoLayout.columnSpan')}
                  min={1}
                  value={item.columnSpan ?? 1}
                  onValueChange={(value) => setItem({ columnSpan: value > 1 ? Math.floor(value) : undefined })}
                />
                <NumberInput
                  label={t('designer.autoLayout.rowSpan')}
                  min={1}
                  value={item.rowSpan ?? 1}
                  onValueChange={(value) => setItem({ rowSpan: value > 1 ? Math.floor(value) : undefined })}
                />
              </>
            )}
          </div>
        </section>
      )}
    </>
  )
}
