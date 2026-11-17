import { useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Rows3 } from 'lucide-react'
import { useRepeaterHost } from '../hooks/useRepeaterHost'
import { useRepeaterItems, type RepeaterItemsStatus } from '../hooks/useRepeaterItems'
import type { DesignerWidget, WidgetComponentProps } from '../types'
import {
  instantiateRepeaterItem,
  repeaterContentSize,
  repeaterItemOffset,
  type RepeaterSettings,
} from '../utils/repeater.utils'

const NO_WIDGETS: DesignerWidget[] = []

const STATUS_MESSAGE_KEYS: Record<Exclude<RepeaterItemsStatus, 'ready'>, string> = {
  loading: 'widgets.repeater.loading',
  error: 'widgets.repeater.loadFailed',
  invalid: 'widgets.repeater.invalidData',
  notConfigured: 'widgets.repeater.notConfigured',
}

/** Runtime state with no item: the repeater's label centred, its state (or no data) below it. */
function RepeaterEmpty({ status, emptyText }: { status: RepeaterItemsStatus; emptyText: string }) {
  const { t } = useTranslation()
  const bad = status === 'error' || status === 'invalid'
  const message = status === 'ready' ? emptyText || t('widgets.repeater.noData') : t(STATUS_MESSAGE_KEYS[status])
  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center"
      data-repeater-state={status}
    >
      <span className="text-sm text-hmi-text-muted">{t('widgets.repeater.label')}</span>
      <span role={bad ? 'alert' : 'status'} className={bad ? 'text-xs text-hmi-bad' : 'text-xs text-hmi-text-muted'}>
        {message}
      </span>
    </div>
  )
}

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
 * (drawn on top, in the first cell). The repeater only outlines that cell, so
 * the canvas shows one item and no sample data.
 */
function DesignFrame({ template, settings }: { template: DesignerWidget[]; settings: RepeaterSettings }) {
  const { t } = useTranslation()
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" data-repeater-design="true">
      <div
        className="absolute rounded-sm border border-dashed border-hmi-accent/60"
        style={cellStyle(0, settings)}
        data-repeater-template-cell="true"
      >
        {template.length === 0 && <Notice>{t('widgets.repeater.dropHint')}</Notice>}
      </div>
    </div>
  )
}

/**
 * REPEATER: repeats its child widgets once per data item (see `repeater.utils`).
 * Runtime and preview draw every item as a nested live canvas inside a
 * scrolling area; the design canvas shows the template in one cell.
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
        <DesignFrame template={template} settings={settings} />
      </div>
    )
  }
  // Nothing to repeat yet: the repeater stays visible, centred, with its state below.
  if (status !== 'ready' || items.length === 0) {
    return <RepeaterEmpty status={status} emptyText={settings.emptyText} />
  }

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
