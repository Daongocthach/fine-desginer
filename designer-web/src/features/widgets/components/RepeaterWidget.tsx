import { useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Rows3 } from 'lucide-react'
import { useRepeaterHost } from '../hooks/useRepeaterHost'
import { useRepeaterItems } from '../hooks/useRepeaterItems'
import type { DesignerWidget, WidgetComponentProps } from '../types'
import {
  instantiateRepeaterItem,
  repeaterContentSize,
  repeaterItemOffset,
  REPEATER_PREVIEW_COPIES,
  type RepeaterItem,
  type RepeaterSettings,
} from '../utils/repeater.utils'
import { SampleDataBadge } from './SampleData'
import { WidgetRenderer } from './WidgetRenderer'

const NO_WIDGETS: DesignerWidget[] = []

function Notice({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'bad' }) {
  return (
    <div
      role={tone === 'bad' ? 'alert' : 'status'}
      className={
        tone === 'bad'
          ? 'grid h-full w-full place-items-center p-2 text-center text-xs text-hmi-bad'
          : 'grid h-full w-full place-items-center p-2 text-center text-xs text-hmi-text-muted'
      }
    >
      {children}
    </div>
  )
}

function cellStyle(index: number, settings: RepeaterSettings) {
  const { x, y } = repeaterItemOffset(index, settings)
  return { left: x, top: y, width: settings.itemWidth, height: settings.itemHeight }
}

/**
 * Design canvas: the template children are the canvas's own editable widgets
 * (drawn on top, in the first cell). The repeater outlines that cell and draws
 * faded, inert copies of the template for the next items with sample data.
 */
function DesignPreview({
  origin,
  template,
  items,
  settings,
  projectId,
}: {
  origin: { x: number; y: number }
  template: DesignerWidget[]
  items: RepeaterItem[]
  settings: RepeaterSettings
  projectId?: string
}) {
  const { t } = useTranslation()
  const { x, y } = origin
  const copies = useMemo(
    () =>
      Array.from({ length: REPEATER_PREVIEW_COPIES }, (_, offset) => {
        const index = offset + 1
        return { index, widgets: instantiateRepeaterItem(template, { x, y }, items[index], index) }
      }),
    [items, template, x, y],
  )
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" data-repeater-design="true">
      <div
        className="absolute rounded-sm border border-dashed border-hmi-accent/60"
        style={cellStyle(0, settings)}
        data-repeater-template-cell="true"
      >
        {template.length === 0 && <Notice>{t('widgets.repeater.dropHint')}</Notice>}
      </div>
      {copies.map(({ index, widgets }) => (
        <div
          key={index}
          aria-hidden="true"
          className="absolute overflow-hidden opacity-40"
          style={cellStyle(index, settings)}
          data-repeater-preview={index}
        >
          {widgets.map((item) => (
            <div
              key={item.id}
              className="absolute"
              style={{ left: item.x, top: item.y, width: item.width, height: item.height, zIndex: item.zIndex }}
            >
              <WidgetRenderer widget={item} projectId={projectId} />
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

/**
 * REPEATER: repeats its child widgets once per data item (see `repeater.utils`).
 * Runtime and preview draw every item as a nested live canvas inside a
 * scrolling area; the design canvas shows the template and two faded copies.
 */
export function RepeaterWidget({ widget, values, projectId, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const host = useRepeaterHost()
  const live = Boolean(runtime && host?.renderItem)
  const { settings, items, status } = useRepeaterItems(widget, values, projectId, live)
  const template = host?.templateOf(widget.id) ?? NO_WIDGETS
  const { x, y } = widget
  // Stable while items and template are, so the item canvases only redraw widgets whose values changed.
  const shown = useMemo(
    () => (live ? items.map((item, index) => instantiateRepeaterItem(template, { x, y }, item, index)) : []),
    [items, live, template, x, y],
  )

  if (!host) {
    return (
      <div className="flex h-full w-full items-center justify-center gap-1.5 text-xs text-hmi-text-muted">
        <Rows3 className="size-4" aria-hidden />
        <span>{t('widgets.repeater.label')}</span>
      </div>
    )
  }
  if (!live) {
    return (
      <div className="relative h-full w-full">
        {items.length > 1 && <SampleDataBadge />}
        <DesignPreview origin={widget} template={template} items={items} settings={settings} projectId={projectId} />
      </div>
    )
  }
  if (status === 'loading') return <Notice>{t('widgets.repeater.loading')}</Notice>
  if (status === 'error') return <Notice tone="bad">{t('widgets.repeater.loadFailed')}</Notice>
  if (status === 'invalid') return <Notice tone="bad">{t('widgets.repeater.invalidData')}</Notice>
  if (status === 'notConfigured') return <Notice>{t('widgets.repeater.notConfigured')}</Notice>
  if (items.length === 0) return settings.emptyText ? <Notice>{settings.emptyText}</Notice> : null

  const content = repeaterContentSize(items.length, settings)
  return (
    <div className="h-full w-full overflow-auto" data-repeater-items={items.length}>
      <div className="relative" style={content}>
        {shown.map((itemWidgets, index) => (
          <div key={index} className="absolute overflow-hidden" style={cellStyle(index, settings)}>
            {host.renderItem?.({
              widgets: itemWidgets,
              width: settings.itemWidth,
              height: settings.itemHeight,
              key: `${widget.id}-${index}`,
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
