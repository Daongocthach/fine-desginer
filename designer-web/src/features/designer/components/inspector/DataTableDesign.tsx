import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AlignCenter, AlignLeft, AlignRight, Play } from 'lucide-react'
import { FormErrorAlert } from '@/common/components/form/FormErrorAlert'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Spinner } from '@/common/components/ui/spinner'
import { Switch } from '@/common/components/ui/switch'
import { Textarea } from '@/common/components/ui/textarea'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { DATABASE_TYPE_LABELS } from '@/features/database-connections/constants'
import { useDatabaseConnections, useExecuteDatabaseQuery } from '@/features/database-connections/hooks'
import type { DatabaseQueryResult } from '@/features/database-connections/types'
import { useProject } from '@/features/projects/hooks'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import { DataTableQueryError, dataTableErrorKey } from '@/features/widgets/utils/data-table-errors.utils'
import {
  DATA_TABLE_FONT_SIZE,
  DATA_TABLE_MAX_ROWS,
  DATA_TABLE_PAGE_SIZES,
  DATA_TABLE_REFRESH_OPTIONS,
  DATA_TABLE_ROW_HEIGHT,
  dataTableSettings,
  mergeDataTableColumns,
  toDataTablePreview,
  type DataTableAlign,
  type DataTableColumnConfig,
} from '@/features/widgets/utils/data-table.utils'
import { getErrorMessage } from '@/services/api'
import { hasShadowEffect } from '../../utils/inspector.utils'
import { InspectorSection } from '../InspectorSection'
import { DesignGroup } from './DesignGroup'
import {
  InspectorHint,
  NumberControl,
  SegmentedControl,
  SelectControl,
  TextControl,
  ToggleControl,
} from './InspectorControls'

/** Connections listed in the select (the server's maximum page size). */
const CONNECTION_LIST_LIMIT = 100
const NO_CONNECTION = '__none__'

interface DataTableDesignProps {
  widget: DesignerWidget
  projectId: string
  onConfigChange: (patch: WidgetConfig) => void
  layout: ReactNode
  appearance: ReactNode
  effects: ReactNode
}

/**
 * Inspector of a DATA_TABLE: connection, SQL, "run & load columns", column
 * settings and display options. Running a query needs EDIT permission on the
 * project (the server checks it too).
 */
export function DataTableDesign({
  widget,
  projectId,
  onConfigChange,
  layout,
  appearance,
  effects,
}: DataTableDesignProps) {
  const { t } = useTranslation()
  const settings = dataTableSettings(widget.config)
  const project = useProject(projectId).data
  const canRun = Boolean(project && project.accessPermission !== 'VIEW')
  const connectionsQuery = useDatabaseConnections(projectId, { offset: 0, limit: CONNECTION_LIST_LIMIT })
  const connections = connectionsQuery.data?.items ?? []
  const selected = connections.find((connection) => connection.id === settings.connectionId)
  const runQuery = useExecuteDatabaseQuery(projectId)
  const [sqlDraft, setSqlDraft] = useState<string | null>(null)
  const [lastRun, setLastRun] = useState<{ result?: DatabaseQueryResult; error?: string } | null>(null)

  const connectionOptions = [
    { value: NO_CONNECTION, label: t('designer.dataTable.noConnection') },
    ...connections.map((connection) => ({
      value: connection.id,
      label: `${connection.name} (${DATABASE_TYPE_LABELS[connection.type]})`,
    })),
    ...(settings.connectionId && !selected && !connectionsQuery.isLoading
      ? [{ value: settings.connectionId, label: t('designer.dataTable.missingConnection') }]
      : []),
  ]

  const commitSql = () => {
    if (sqlDraft !== null && sqlDraft !== settings.query) onConfigChange({ dataQuery: sqlDraft })
    setSqlDraft(null)
  }

  const handleRun = () => {
    const query = (sqlDraft ?? settings.query).trim()
    commitSql()
    if (!settings.connectionId || !query) return
    setLastRun(null)
    runQuery.mutate(
      { connectionId: settings.connectionId, payload: { query, maxRows: settings.maxRows } },
      {
        onSuccess: (result) => {
          if (!result.success) {
            // A refused query names the rule (and keyword); other failures add the database's message.
            const message = result.invalidReason
              ? t(`designer.dataTable.invalidReasons.${result.invalidReason}`, { token: result.invalidToken ?? '' })
              : t(dataTableErrorKey(new DataTableQueryError(result)))
            setLastRun({ error: !result.invalidReason && result.detail ? `${message} ${result.detail}` : message })
            return
          }
          setLastRun({ result })
          onConfigChange({
            dataColumns: mergeDataTableColumns(settings.columns, result.columns),
            dataPreview: toDataTablePreview(result),
          })
        },
        onError: (error) => {
          const key = dataTableErrorKey(error)
          setLastRun({
            error: key === 'widgets.dataTable.errors.LOAD_FAILED' ? getErrorMessage(error, t(key)) : t(key),
          })
        },
      },
    )
  }

  const updateColumn = (key: string, patch: Partial<DataTableColumnConfig>) =>
    onConfigChange({
      dataColumns: settings.columns.map((column) => (column.key === key ? { ...column, ...patch } : column)),
    })

  const refreshLabel = (ms: number) =>
    ms === 0 ? t('designer.dataTable.refreshOff') : t('designer.dataTable.refreshEvery', { seconds: ms / 1000 })

  return (
    <>
      <DesignGroup kind="content">
        <InspectorSection id="design.dataTableSource" title={t('designer.dataTable.sections.source')}>
          <SelectControl
            label={t('designer.dataTable.connection')}
            value={settings.connectionId || NO_CONNECTION}
            options={connectionOptions}
            onChange={(value) => onConfigChange({ dataConnectionId: value === NO_CONNECTION ? '' : value })}
          />
          {!connectionsQuery.isLoading && connections.length === 0 && (
            <InspectorHint>{t('designer.dataTable.noConnectionsHint')}</InspectorHint>
          )}
          <Textarea
            label={t('designer.dataTable.query')}
            value={sqlDraft ?? settings.query}
            onChange={(event) => setSqlDraft(event.target.value)}
            onBlur={commitSql}
            placeholder="SELECT id, name, value FROM measurements ORDER BY id DESC"
            spellCheck={false}
            rows={6}
            className="min-h-[120px] font-mono text-xs"
          />
          <NumberControl
            label={t('designer.dataTable.maxRows')}
            value={settings.maxRows}
            min={1}
            max={DATA_TABLE_MAX_ROWS}
            onChange={(dataMaxRows) => onConfigChange({ dataMaxRows })}
          />
          {canRun && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-full gap-1.5"
              onClick={handleRun}
              disabled={runQuery.isPending || !settings.connectionId || !(sqlDraft ?? settings.query).trim()}
            >
              {runQuery.isPending ? <Spinner className="size-3.5" /> : <Play className="size-3.5" />}
              <span>{t('designer.dataTable.run')}</span>
            </Button>
          )}
          {lastRun?.error && <FormErrorAlert message={lastRun.error} className="p-2 text-xs" />}
          {lastRun?.result && (
            <p role="status" className="text-2xs text-success">
              {t('designer.dataTable.runSummary', {
                count: lastRun.result.rowCount,
                columns: lastRun.result.columns.length,
                ms: lastRun.result.durationMs,
              })}
              {lastRun.result.truncated && ` ${t('designer.dataTable.runTruncated')}`}
            </p>
          )}
        </InspectorSection>

        <InspectorSection id="design.dataTableColumns" title={t('designer.dataTable.sections.columns')}>
          {settings.columns.length === 0 ? (
            <InspectorHint>{t('designer.dataTable.noColumnsHint')}</InspectorHint>
          ) : (
            <ul className="space-y-1.5">
              {settings.columns.map((column) => (
                <ColumnRow key={column.key} column={column} onChange={(patch) => updateColumn(column.key, patch)} />
              ))}
            </ul>
          )}
        </InspectorSection>

        <InspectorSection id="design.dataTableDisplay" title={t('designer.dataTable.sections.display')}>
          <TextControl
            enableSymbols
            label={t('designer.properties.title')}
            value={settings.title}
            commitOnBlur
            onChange={(title) => onConfigChange({ title })}
          />
          <SelectControl
            label={t('designer.dataTable.refresh')}
            value={String(settings.refreshMs)}
            options={DATA_TABLE_REFRESH_OPTIONS.map((ms) => ({ value: String(ms), label: refreshLabel(ms) }))}
            onChange={(value) => onConfigChange({ dataRefreshMs: Number(value) })}
          />
          <SelectControl
            label={t('designer.dataTable.pageSize')}
            value={String(settings.pageSize)}
            options={DATA_TABLE_PAGE_SIZES.map((size) => ({
              value: String(size),
              label: t('designer.dataTable.rowsPerPage', { count: size }),
            }))}
            onChange={(value) => onConfigChange({ dataPageSize: Number(value) })}
          />
          <ToggleControl
            label={t('designer.dataTable.showSearch')}
            value={settings.showSearch}
            onChange={(dataShowSearch) => onConfigChange({ dataShowSearch })}
          />
          <ToggleControl
            label={t('designer.inspector.fields.showColumnHeader')}
            value={settings.showHeader}
            onChange={(dataShowHeader) => onConfigChange({ dataShowHeader })}
          />
          <NumberControl
            label={t('designer.dataTable.rowHeight')}
            value={settings.rowHeight}
            min={DATA_TABLE_ROW_HEIGHT.min}
            max={DATA_TABLE_ROW_HEIGHT.max}
            unit="px"
            onChange={(dataRowHeight) => onConfigChange({ dataRowHeight })}
          />
          <NumberControl
            label={t('designer.dataTable.fontSize')}
            value={settings.fontSize}
            min={DATA_TABLE_FONT_SIZE.min}
            max={DATA_TABLE_FONT_SIZE.max}
            unit="px"
            onChange={(dataFontSize) => onConfigChange({ dataFontSize })}
          />
        </InspectorSection>
      </DesignGroup>
      <DesignGroup kind="layout">{layout}</DesignGroup>
      {appearance}
      <DesignGroup kind="effects" configured={hasShadowEffect(widget.config)}>
        {effects}
      </DesignGroup>
    </>
  )
}

function ColumnRow({
  column,
  onChange,
}: {
  column: DataTableColumnConfig
  onChange: (patch: Partial<DataTableColumnConfig>) => void
}) {
  const { t } = useTranslation()
  const [labelDraft, setLabelDraft] = useState<string | null>(null)
  const commitLabel = () => {
    if (labelDraft !== null && labelDraft !== column.label) onChange({ label: labelDraft.trim() || column.key })
    setLabelDraft(null)
  }
  return (
    <li className="space-y-1 rounded-lg border border-border/70 p-1.5">
      <div className="flex items-center gap-1.5">
        <Switch
          checked={column.visible}
          onCheckedChange={(visible) => onChange({ visible })}
          aria-label={t('designer.dataTable.columnVisible', { column: column.key })}
          size="sm"
          className="shrink-0"
        />
        <Input
          value={labelDraft ?? column.label}
          onChange={(event) => setLabelDraft(event.target.value)}
          onBlur={commitLabel}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
          }}
          aria-label={t('designer.dataTable.columnLabel', { column: column.key })}
          className="h-7 min-w-0 flex-1 px-2 text-xs"
        />
      </div>
      <div className="flex items-center gap-1.5 pl-1">
        <SimpleTooltip content={column.key}>
          <span className="min-w-0 flex-1 truncate font-mono text-3xs text-muted-foreground">{column.key}</span>
        </SimpleTooltip>
        <div className="w-24 shrink-0">
          <SegmentedControl<DataTableAlign>
            label={t('designer.dataTable.columnAlign', { column: column.key })}
            hideLabel
            value={column.align}
            options={[
              { value: 'left', label: t('designer.dataTable.alignLeft'), icon: <AlignLeft className="size-3" /> },
              { value: 'center', label: t('designer.dataTable.alignCenter'), icon: <AlignCenter className="size-3" /> },
              { value: 'right', label: t('designer.dataTable.alignRight'), icon: <AlignRight className="size-3" /> },
            ]}
            onChange={(align) => onChange({ align })}
          />
        </div>
      </div>
    </li>
  )
}
