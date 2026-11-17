import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Play } from 'lucide-react'
import { FormErrorAlert } from '@/common/components/form/FormErrorAlert'
import { Button } from '@/common/components/ui/button'
import { Spinner } from '@/common/components/ui/spinner'
import { Textarea } from '@/common/components/ui/textarea'
import { DATABASE_TYPE_LABELS } from '@/features/database-connections/constants'
import { RUNTIME_DB_CONNECTION_ID } from '@/features/database-connections/constants/runtime-db.constants'
import { useDatabaseConnections, useExecuteDatabaseQuery } from '@/features/database-connections/hooks'
import type { DatabaseQueryResult } from '@/features/database-connections/types'
import { useProject } from '@/features/projects/hooks'
import type { WidgetConfig } from '@/features/widgets/types'
import { DataTableQueryError, dataTableErrorKey } from '@/features/widgets/utils/data-table-errors.utils'
import {
  DATA_TABLE_MAX_ROWS,
  dataTableSettings,
  mergeDataTableColumns,
  toDataTablePreview,
} from '@/features/widgets/utils/data-table.utils'
import { getErrorMessage } from '@/services/api'
import { InspectorHint, NumberControl, SelectControl } from './InspectorControls'
import { Section } from './widget-design/DesignFields'

/** Connections listed in the select (the server's maximum page size). */
const CONNECTION_LIST_LIMIT = 100
const NO_CONNECTION = '__none__'

export interface DataTableSourceSectionProps {
  config: WidgetConfig
  projectId: string
  onConfigChange: (patch: WidgetConfig) => void
  /** Also keep the column settings of the result (DATA_TABLE); a repeater only keeps the preview rows. */
  withColumns?: boolean
}

/**
 * Database source of a DATA_TABLE or REPEATER: connection, SQL, row limit and
 * "run & load columns" (the result becomes the design preview). Running a
 * query needs EDIT permission on the project (the server checks it too).
 */
export function DataTableSourceSection({
  config,
  projectId,
  onConfigChange,
  withColumns = false,
}: DataTableSourceSectionProps) {
  const { t } = useTranslation()
  const settings = dataTableSettings(config)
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
    { value: RUNTIME_DB_CONNECTION_ID, label: t('designer.dataTable.runtimeDb') },
    ...connections.map((connection) => ({
      value: connection.id,
      label: `${connection.name} (${DATABASE_TYPE_LABELS[connection.type]})`,
    })),
    ...(settings.connectionId &&
    !selected &&
    settings.connectionId !== RUNTIME_DB_CONNECTION_ID &&
    !connectionsQuery.isLoading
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
            ...(withColumns ? { dataColumns: mergeDataTableColumns(settings.columns, result.columns) } : {}),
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

  return (
    <Section flat id="dataTableSource" title={t('designer.dataTable.sections.source')}>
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
    </Section>
  )
}
