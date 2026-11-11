export const widgetKeys = {
  all: ['widgets'] as const,
  screen: (screenId: string) => [...widgetKeys.all, 'screen', screenId] as const,
  /** Rows of a tag list table; `dataKey` is the session/source (see `TagListTableData.key`). */
  tagListPage: (
    dataKey: string,
    projectId: string,
    widgetId: string,
    q: string,
    datasourceId: string,
    offset: number,
    limit: number,
  ) => [...widgetKeys.all, 'tag-list', dataKey, projectId, widgetId, q, datasourceId, offset, limit] as const,
  /** Rows of an HTTP table: `source` is the call source (see `HttpTableSource.key`). */
  httpTable: (source: string, projectId: string, widgetId: string, datasource: string) =>
    [...widgetKeys.all, 'http-table', source, projectId, widgetId, datasource] as const,
  /** Rows of a DATA_TABLE; `sourceKey` is the session/source (see `DataTableSource.key`). */
  dataTable: (
    sourceKey: string,
    projectId: string,
    widgetId: string,
    connectionId: string,
    query: string,
    maxRows: number,
  ) => [...widgetKeys.all, 'data-table', sourceKey, projectId, widgetId, connectionId, query, maxRows] as const,
}
