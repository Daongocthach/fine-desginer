import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCreateTag, useProjectTags } from '@/features/tags/hooks/useTags'
import type { Tag } from '@/features/tags/types'
import { tagKeys } from '@/features/tags/tags.keys'
import { createDatasource, deleteDatasource, updateDatasource } from '../services'
import { previewHttpApi, type HttpApiConfig, type HttpApiPreview } from '../services/http-api.service'
import { datasourceKeys } from '../datasources.keys'
import type { Datasource } from '../types'
import { cellTag, type CellColumn } from '../utils/cell-tag.utils'
import { parseHttpHeaders, validHttpUrl } from '../utils/http-api.utils'
import { POLL_INTERVAL_MS } from '../constants/table-tags.constants'
import { randomUuid } from '@/utils/uuid.utils'

export function useHttpApiTags(
  projectId: string,
  initial: Datasource | null,
  onPickTag: ((tag: Tag) => void) | undefined,
  onClose: () => void,
) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [saved, setSaved] = useState(initial)
  const [name, setName] = useState(initial?.name ?? '')
  const [url, setUrl] = useState(String(initial?.config?.url ?? ''))
  const [method, setMethod] = useState<'GET' | 'POST'>(initial?.config?.method === 'POST' ? 'POST' : 'GET')
  const [headersText, setHeadersText] = useState(
    Object.entries(initial?.config?.headers ?? {})
      .map(([key, value]) => `${key}: ${value}`)
      .join('\n'),
  )
  const [body, setBody] = useState(String(initial?.config?.body ?? ''))
  const [rowsPath, setRowsPath] = useState(String(initial?.config?.rowsPath ?? ''))
  const [keyColumn, setKeyColumn] = useState<string | null>(
    typeof initial?.config?.keyColumn === 'string' ? initial.config.keyColumn : null,
  )
  const [pollIntervalMs, setPollIntervalMs] = useState<number>(
    typeof initial?.config?.pollIntervalMs === 'number' ? initial.config.pollIntervalMs : POLL_INTERVAL_MS.default,
  )
  const [result, setResult] = useState<HttpApiPreview>()
  const [resultSource, setResultSource] = useState('')
  const source = JSON.stringify([url, method, headersText, method === 'POST' ? body : null, rowsPath])
  const tags = useProjectTags(projectId)
  const create = useCreateTag()
  let headers: Record<string, string> = {}
  let headersInvalid = false
  try {
    headers = parseHttpHeaders(headersText)
  } catch {
    headersInvalid = true
  }
  const config: HttpApiConfig = {
    url,
    method,
    headers,
    body: method === 'POST' ? body : null,
    rowsPath,
    keyColumn,
    pollIntervalMs,
  }
  // A REST function with PUT/DELETE is not a tag: this dialog must not run or overwrite it.
  const restOnly = initial?.config?.method === 'PUT' || initial?.config?.method === 'DELETE'
  const canRun = validHttpUrl(url) && !headersInvalid && !restOnly
  const valid =
    canRun &&
    !!name.trim() &&
    Number.isInteger(pollIntervalMs) &&
    pollIntervalMs >= POLL_INTERVAL_MS.min &&
    pollIntervalMs <= POLL_INTERVAL_MS.max
  const saveApi = async () => {
    if (!valid) throw new Error(t('httpApiTags.invalidConfig'))
    // Keeps the keys this dialog does not edit (e.g. the REST description).
    const payload = { name: name.trim(), type: 'HTTP_API', config: { ...saved?.config, ...config } }
    if (saved?.name === payload.name && JSON.stringify(saved.config) === JSON.stringify(payload.config)) return saved
    const next = saved
      ? await updateDatasource(projectId, saved.id, payload)
      : await createDatasource(projectId, { ...payload, externalId: randomUuid() })
    setSaved(next)
    await client.invalidateQueries({ queryKey: datasourceKeys.project(projectId) })
    return next
  }
  const save = useMutation({ mutationFn: saveApi })
  const run = useMutation({
    mutationFn: async () => {
      const next = await previewHttpApi(projectId, config)
      setResult(next)
      setResultSource(source)
    },
  })
  const autoRun = useRef(Boolean(initial && canRun))
  useEffect(() => {
    if (!autoRun.current) return
    autoRun.current = false
    run.mutate()
  }, [run])
  const pick = useMutation({
    mutationFn: async ({ key, column }: { key: string; column: CellColumn }) => {
      if (source !== resultSource || !result?.success || result.truncated) throw new Error(t('queryTags.failed'))
      const datasource = await saveApi()
      const cell = cellTag(datasource.name, key, column)
      const existing = tags.data?.find(
        (tag) => tag.datasourceId === datasource.id && tag.externalId === cell.externalId,
      )
      const tag = existing ?? (await create.mutateAsync({ projectId, datasourceId: datasource.id, ...cell }))
      onPickTag?.(tag)
      onClose()
    },
  })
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
    url,
    setUrl,
    method,
    setMethod,
    headersText,
    setHeadersText,
    body,
    setBody,
    rowsPath,
    setRowsPath,
    keyColumn,
    setKeyColumn,
    pollIntervalMs,
    setPollIntervalMs,
    result: source === resultSource ? result : undefined,
    headersInvalid,
    canRun,
    restOnly,
    valid,
    tags: tags.data ?? [],
    tagsReady: tags.isSuccess,
    datasourceId: saved?.id,
    saved: Boolean(saved),
    save,
    run,
    pick,
    remove,
    busy: save.isPending || run.isPending || pick.isPending || remove.isPending,
    error: save.error ?? run.error ?? pick.error ?? remove.error ?? tags.error,
  }
}
