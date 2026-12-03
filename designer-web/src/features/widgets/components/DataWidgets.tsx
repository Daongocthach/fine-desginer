import { ServerAlarmList } from '@/features/monitoring/components/ServerAlarmList'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TriangleAlert } from 'lucide-react'
import type { WidgetComponentProps } from '../types'
import { useTagListTable } from '../hooks/useTagListTable'
import { useWidgetLocale } from '../hooks/useWidgetLocale'
import { widgetText as text } from '../utils/widget-values.utils'
import { ChartNoData, SampleDataBadge } from './SampleData'
import { cellBindingIndex, cellBindingProperty, columnRules, columnStyleKey, defaultColumnAlign, formatTagReading, tableCellKey, tagListColumnAlign, tagListColumnWidth, tagListSettings, tagTableModel, tagTableRowSource, type TagListColumn } from '../utils/tag-table.utils'

import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { bindingDataState } from '../utils/data-state.utils'
import { TableFrame } from './TableFrame'
import type { Column, Row } from './table-frame.types'

/** ALARM_LIST: alarm events of the alarm engine (`source: 'server'`) or rows of a bound tag. */
export function AlarmListWidget(props: WidgetComponentProps) {
  return props.widget.config.source === 'server' ? <ServerAlarmList {...props} /> : <TagAlarmListWidget {...props} />
}

function TagAlarmListWidget({ widget, values, tagSnapshot, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const listKind = config.listKind === 'events' ? 'events' : 'alarms'
  const isEvents = listKind === 'events'
  const sampleAllowed = useWidgetSampleMode(runtime)

  // Bound rows property
  const boundRowsState = bindingDataState(widget, 'rows', tagSnapshot)
  const isBound = boundRowsState !== 'unbound'

  let parsedRows: Row[] | null = null
  let parseError = false

  const rawRows = values?.rows !== undefined ? values.rows : config.rows

  if (rawRows !== undefined && rawRows !== null) {
    if (Array.isArray(rawRows)) {
      parsedRows = rawRows.filter((row): row is Row => Boolean(row) && typeof row === 'object' && !Array.isArray(row))
    } else if (typeof rawRows === 'string') {
      try {
        const json = JSON.parse(rawRows)
        if (Array.isArray(json)) {
          parsedRows = json.filter((row): row is Row => Boolean(row) && typeof row === 'object' && !Array.isArray(row))
        } else {
          parseError = true
        }
      } catch {
        parseError = true
      }
    } else {
      parseError = true
    }
  }

  // State determination
  const sample = !isBound && !Array.isArray(config.rows)

  if (isBound) {
    if (boundRowsState === 'pending') {
      return (
        <div role="status" className="flex h-full w-full items-center justify-center p-4 text-xs text-hmi-text-muted">
          {t('widgets.alarmList.waiting', 'Đang chờ dữ liệu…')}
        </div>
      )
    }
    if (boundRowsState === 'bad') {
      return (
        <div role="alert" className="flex h-full w-full items-center justify-center p-4 text-xs text-hmi-bad">
          {t('widgets.alarmList.sourceError', 'Mất kết nối nguồn dữ liệu')}
        </div>
      )
    }
    if (parseError) {
      return (
        <div role="alert" className="flex h-full w-full items-center justify-center p-4 text-xs text-hmi-bad">
          {t('widgets.alarmList.invalid', 'Dữ liệu không hợp lệ')}
        </div>
      )
    }
  } else if (!sampleAllowed && sample) {
    return (
      <ChartNoData
        message={
          isEvents ? t('widgets.eventList.noSource', 'Chưa cấu hình nguồn sự kiện') : t('widgets.alarmList.noSource')
        }
      />
    )
  }

  let finalRows: Row[] = []
  if (parsedRows) {
    finalRows = parsedRows
  } else if (sample && sampleAllowed && Array.isArray(config.sampleRows)) {
    // Template illustration rows (designer and previews only).
    finalRows = (config.sampleRows as unknown[]).filter(
      (row): row is Row => Boolean(row) && typeof row === 'object' && !Array.isArray(row),
    )
  } else if (sample && sampleAllowed) {
    finalRows = isEvents
      ? [
          {
            time: '10:30:12',
            event: t('widgets.samples.eventStart', 'Khởi động bơm P-101'),
            detail: t('widgets.samples.detailManual', 'Vận hành bằng tay'),
            user: 'admin',
          },
          {
            time: '09:15:00',
            event: t('widgets.samples.eventValve', 'Đóng van V-102'),
            detail: t('widgets.samples.detailAuto', 'Tự động theo mức nước'),
            user: 'system',
          },
        ]
      : [
          {
            time: '10:21:15',
            level: t('widgets.severity.high'),
            source: t('widgets.samples.furnace'),
            message: t('widgets.samples.highTemperature'),
          },
          {
            time: '10:18:42',
            level: t('widgets.severity.medium'),
            source: t('widgets.samples.robotCell'),
            message: t('widgets.samples.safetyDoorOpened'),
          },
        ]
  }

  if (isBound && finalRows.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center p-4 text-xs text-hmi-text-muted">
        {isEvents
          ? t('widgets.eventList.empty', 'Không có sự kiện gần đây')
          : t('widgets.alarmList.empty', 'Không có cảnh báo đang hoạt động')}
      </div>
    )
  }

  const columns: Column[] = Array.isArray(config.columns)
    ? (config.columns as Array<{ key: string; label?: string; width?: unknown; align?: unknown }>)
        .filter((col) => col && typeof col.key === 'string')
        .map((col) => ({
          key: col.key,
          label: col.label || col.key,
          width: typeof col.width === 'number' && col.width > 0 ? col.width : undefined,
          align: col.align === 'center' || col.align === 'right' ? col.align : undefined,
          // Value rules per row field (e.g. a colored severity cell): `config.columnRules[<key>]`.
          rules: columnRules(config, col.key),
        }))
    : isEvents
      ? [
          { key: 'time', label: t('widgets.eventList.columns.time', 'Thời gian'), width: 100 },
          { key: 'event', label: t('widgets.eventList.columns.event', 'Sự kiện'), width: 150 },
          { key: 'detail', label: t('widgets.eventList.columns.detail', 'Chi tiết') },
          { key: 'user', label: t('widgets.eventList.columns.user', 'Người dùng'), width: 100 },
        ]
      : [
          { key: 'time', label: t('widgets.alarmList.columns.time'), width: 90 },
          { key: 'level', label: t('widgets.alarmList.columns.level'), width: 100 },
          { key: 'source', label: t('widgets.alarmList.columns.source'), width: 120 },
          { key: 'message', label: t('widgets.alarmList.columns.message') },
        ]

  const showHeader = config.showHeader !== false

  const table = (
    <TableFrame
      title={
        showHeader
          ? text(
              widget.config.title,
              isEvents ? t('widgets.fallback.recentEvents', 'Nhật ký sự kiện') : t('widgets.fallback.activeAlarms'),
            )
          : ''
      }
      columns={columns}
      rows={finalRows}
      alarm={!isEvents}
      config={widget.config}
    />
  )

  return sample && sampleAllowed ? (
    <div className="relative h-full w-full">
      <SampleDataBadge />
      {table}
    </div>
  ) : (
    table
  )
}

export function AlarmInfoWidget({ widget }: WidgetComponentProps) {
  const { t } = useTranslation()
  const locale = useWidgetLocale()
  const config = widget.config
  const severity = text(config.severity, t('widgets.severity.high'))
  const sample = typeof config.title !== 'string' || typeof config.message !== 'string'
  return (
    <div className="flex h-full w-full gap-3 rounded-xl border border-hmi-bad/25 bg-hmi-bad/10 p-4 text-hmi-text">
      <TriangleAlert className="mt-0.5 shrink-0 text-hmi-bad" size={22} />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <strong className="truncate">{text(config.title, t('widgets.fallback.activeAlarm'))}</strong>
          <span className="rounded-full bg-hmi-bad px-2 py-0.5 text-3xs font-bold text-hmi-surface">{severity}</span>
          {sample && <SampleDataBadge className="" />}
        </div>
        <p className="mt-1 text-sm">{text(config.message, t('widgets.fallback.alarmDetails'))}</p>
        <p className="mt-2 text-xs opacity-70">
          {text(config.source, t('widgets.fallback.source'))} ·{' '}
          {text(config.time, new Date().toLocaleTimeString(locale))}
        </p>
      </div>
    </div>
  )
}

export function TagTableWidget(props: WidgetComponentProps) {
  return tagTableRowSource(props.widget.config) === 'tags' ? <TagListTable {...props} /> : <CellTagTable {...props} />
}

/** Tag list mode: one row per project tag, loaded and read live one page at a time. */
function TagListTable({ widget, projectId, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const locale = useWidgetLocale()
  const settings = tagListSettings(widget.config)
  const [page, setPage] = useState(1)
  const { items, total, loading, error, values } = useTagListTable(widget.id, projectId, settings, page)
  const dimmed = new Set<string>()
  const rows = items.map((item, index) => {
    const reading = values[item.id]
    const quality = reading?.quality
    if (quality && quality.toLowerCase() !== 'good') dimmed.add(`${index}:value`)
    const cells: Row = {}
    for (const column of settings.columns) {
      if (column === 'value') cells.value = reading ? formatTagReading(reading.value) : undefined
      else if (column === 'quality') cells.quality = quality
      else if (column === 'updatedAt')
        cells.updatedAt = reading?.timestamp ? new Date(reading.timestamp).toLocaleTimeString(locale) : undefined
      else if (column === 'unit') cells.unit = item.unit ?? ''
      else cells[column] = item[column] ?? ''
    }
    return cells
  })
  const totalPages = Math.max(1, Math.ceil(total / settings.pageSize))
  return (
    <TableFrame
      title={text(widget.config.title, t('widgets.fallback.tagList'))}
      columns={settings.columns.map((column) => ({
        key: column,
        label: t(`widgets.tagTable.tagColumns.${column}`),
        align: tagListColumnAlign(widget.config, column),
        width: tagListColumnWidth(widget.config, column),
        headerKey: tableCellKey({ kind: 'tagHeader', column }),
        rules: columnRules(widget.config, { mode: 'tags', column }),
        resizeId: runtime ? undefined : column,
      }))}
      rows={rows}
      dimmed={dimmed}
      config={widget.config}
      // One template per column styles every row of the tag list.
      bodyKey={(_, column) => tableCellKey({ kind: 'tagBody', column: column as TagListColumn })}
      remote={{
        page: Math.min(page, totalPages),
        pageSize: settings.pageSize,
        total,
        onPageChange: setPage,
        status: error
          ? t('widgets.tagTable.loadError')
          : loading
            ? t('widgets.tagTable.loading')
            : !projectId
              ? t('widgets.tagTable.noProject')
              : total === 0
                ? t('widgets.tagTable.noTags')
                : undefined,
      }}
    />
  )
}

function CellTagTable({ widget, values, tagSnapshot, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const sampleAllowed = useWidgetSampleMode(runtime)
  const stored = tagTableModel(widget.config, t)
  // Sample rows of a table without rows of its own are a designer aid only.
  const model = stored.isSample && !sampleAllowed ? { ...stored, rows: [] } : stored
  const sample = stored.isSample && sampleAllowed
  // One lookup per cell instead of scanning every binding (tables have up to 800 cells).
  const bindingIndex = cellBindingIndex(widget.bindings)
  const dimmed = new Set<string>()
  const rows = model.rows.map((row, index) => {
    const cells: Row = {}
    for (const column of model.columns) {
      const property = cellBindingProperty(row.id, column.id)
      const binding = bindingIndex.get(property)
      const staticText = row.cells[column.id]?.text
      if (binding?.tagId && values && property in values) {
        cells[column.id] = values[property]
        const quality = tagSnapshot?.[binding.tagId]?.quality
        if (quality && quality.toLowerCase() !== 'good') dimmed.add(`${index}:${column.id}`)
      } else {
        // Without a live reading (designer, disconnected tag) the static text is the placeholder.
        cells[column.id] = staticText || (binding?.tagId ? undefined : '')
      }
    }
    return cells
  })
  const table = (
    <TableFrame
      title={text(widget.config.title, t('widgets.fallback.machineStatus'))}
      columns={model.columns.map((column) => {
        const ref = { mode: 'cells' as const, columnId: column.id }
        return {
          key: column.id,
          label: column.label,
          align: defaultColumnAlign(column),
          width: column.width,
          headerKey: tableCellKey({ kind: 'header', columnId: column.id }),
          styleKey: columnStyleKey(ref),
          rules: columnRules(widget.config, ref),
          resizeId: runtime ? undefined : column.id,
        }
      })}
      rows={rows}
      dimmed={dimmed}
      config={widget.config}
      emptyText={runtime ? undefined : t('widgets.tagTable.noRows')}
      bodyKey={(rowIndex, columnId) => {
        const row = model.rows[rowIndex]
        return row ? tableCellKey({ kind: 'body', rowId: row.id, columnId }) : undefined
      }}
    />
  )
  return sample ? (
    <div className="relative h-full w-full">
      <SampleDataBadge />
      {table}
    </div>
  ) : (
    table
  )
}

export { LineChartWidget, RealtimeTrendWidget } from './LineChartWidget'
