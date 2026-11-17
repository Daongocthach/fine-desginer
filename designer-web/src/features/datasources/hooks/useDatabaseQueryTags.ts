import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useProjectTags, useCreateTag } from '@/features/tags/hooks/useTags'
import { useDatabaseConnections } from '@/features/database-connections/hooks/useDatabaseConnections'
import { executeDatabaseQuery } from '@/features/database-connections/services/database-connection.service'
import type { DatabaseQueryResult } from '@/features/database-connections/types'
import type { Tag } from '@/features/tags/types'
import { tagKeys } from '@/features/tags/tags.keys'
import { createDatasource, deleteDatasource, updateDatasource } from '../services'
import { datasourceKeys } from '../datasources.keys'
import type { Datasource } from '../types'
import { databaseCellTag } from '../utils/database-query.utils'
import type { CellColumn } from '../utils/cell-tag.utils'
import { POLL_INTERVAL_MS } from '../constants/table-tags.constants'
import { randomUuid } from '@/utils/uuid.utils'

/** Poll interval of a saved query, in ms. The server clamps to the same range. */
export { POLL_INTERVAL_MS } from '../constants/table-tags.constants'

export function useDatabaseQueryTags(
  projectId: string,
  initial: Datasource | null,
  onPickTag: ((tag: Tag) => void) | undefined,
  onClose: () => void,
) {
  const client = useQueryClient()
  const [saved, setSaved] = useState(initial)
  const [name, setName] = useState(initial?.name ?? '')
  const [chosenConnectionId, setConnectionId] = useState(String(initial?.config?.connectionId ?? ''))
  const [sql, setSql] = useState(String(initial?.config?.sql ?? ''))
  const [keyColumn, setKeyColumn] = useState<string | null>(
    typeof initial?.config?.keyColumn === 'string' ? initial.config.keyColumn : null,
  )
  const savedPollInterval = initial?.config?.pollIntervalMs
  const [pollIntervalMs, setPollIntervalMs] = useState<number>(
    typeof savedPollInterval === 'number' && Number.isFinite(savedPollInterval)
      ? savedPollInterval
      : POLL_INTERVAL_MS.default,
  )
  const [result, setResult] = useState<DatabaseQueryResult>()
  const [resultSource, setResultSource] = useState('')
  const connections = useDatabaseConnections(projectId, { offset: 0, limit: 100 })
  // One connection in the project: nothing to choose.
  const onlyConnection = connections.data?.items.length === 1 ? connections.data.items[0].id : ''
  const connectionId = chosenConnectionId || onlyConnection
  const tags = useProjectTags(projectId)
  const create = useCreateTag()
  const source = JSON.stringify([connectionId, sql])
  const config = { connectionId, sql, keyColumn, pollIntervalMs }
  const saveQuery = async () => {
    const payload = { name: name.trim(), type: 'DATABASE_QUERY', config }
    if (saved?.name === payload.name && JSON.stringify(saved.config) === JSON.stringify(config)) return saved
    const next = saved
      ? await updateDatasource(projectId, saved.id, payload)
      : await createDatasource(projectId, { ...payload, externalId: randomUuid() })
    setSaved(next)
    await client.invalidateQueries({ queryKey: datasourceKeys.project(projectId) })
    return next
  }
  const save = useMutation({ mutationFn: saveQuery })
  const run = useMutation({
    mutationFn: async () => {
      const next = await executeDatabaseQuery(projectId, connectionId, { query: sql, maxRows: 500 })
      setResult(next)
      setResultSource(source)
    },
  })
  // A saved query opens with its result, so its cells can be picked at once.
  const autoRun = useRef(Boolean(initial && connectionId && sql.trim()))
  useEffect(() => {
    if (!autoRun.current) return
    autoRun.current = false
    run.mutate()
  }, [run])
  const pick = useMutation({
    mutationFn: async ({ key, column }: { key: string; column: CellColumn }) => {
      const datasource = await saveQuery()
      const cell = databaseCellTag(datasource.name, key, column)
      const existing = tags.data?.find(
        (tag) => tag.datasourceId === datasource.id && tag.externalId === cell.externalId,
      )
      const tag = existing ?? (await create.mutateAsync({ projectId, datasourceId: datasource.id, ...cell }))
      onPickTag?.(tag)
      onClose()
    },
  })
  // Deletes the query with its tags and their bindings.
  const remove = useMutation({
    mutationFn: async () => {
      if (!saved) return
      await deleteDatasource(projectId, saved.id)
      await Promise.all([
        client.invalidateQueries({ queryKey: datasourceKeys.project(projectId) }),
        client.invalidateQueries({ queryKey: tagKeys.project(projectId) }),
      ])
      onClose()
    },
  })
  return {
    name,
    setName,
    connectionId,
    setConnectionId,
    sql,
    setSql,
    keyColumn,
    setKeyColumn,
    pollIntervalMs,
    setPollIntervalMs,
    result: source === resultSource ? result : undefined,
    connections,
    tags: tags.data ?? [],
    datasourceId: saved?.id,
    save,
    run,
    pick,
    remove,
    saved: Boolean(saved),
    busy: save.isPending || run.isPending || pick.isPending || remove.isPending,
    error: save.error ?? run.error ?? pick.error ?? remove.error ?? connections.error ?? tags.error,
    valid:
      !!name.trim() &&
      !!connectionId &&
      !!sql.trim() &&
      Number.isInteger(pollIntervalMs) &&
      pollIntervalMs >= POLL_INTERVAL_MS.min &&
      pollIntervalMs <= POLL_INTERVAL_MS.max,
    tagsReady: tags.isSuccess,
  }
}
