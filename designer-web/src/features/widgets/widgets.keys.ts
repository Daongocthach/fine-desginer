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
}
