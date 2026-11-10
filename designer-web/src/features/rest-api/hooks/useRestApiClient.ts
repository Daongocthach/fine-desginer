import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { useDeleteDatasource } from '@/features/datasources/hooks/useDatasourceMutations'
import { useRestApiFunctions } from './useRestApiFunctions'
import { useRestRequestDraft } from './useRestRequestDraft'
import { useSaveRestFunction } from './useSaveRestFunction'
import { useSendRestRequest } from './useSendRestRequest'
import { buildScriptSnippet } from '../utils/rest-api-snippet.utils'
import {
  draftFromDatasource,
  draftSendPayload,
  emptyRestDraft,
  hasInvalidHeaders,
  isDraftUrlValid,
  persistedSnapshot,
} from '../utils/rest-api-draft.utils'
import { draftVarNames } from '../utils/rest-api-vars.utils'
import { isNameTaken, toRestFunctions } from '../utils/rest-api-function.utils'
import type { RestFunction } from '../types/rest-api.types'

export interface UseRestApiClientOptions {
  projectId: string
  canEdit: boolean
  /** Function to open first; null starts with an empty request. */
  initialFunctionId: string | null
}

/** Everything the REST client dialog needs: selection, draft, send, save and delete. */
export function useRestApiClient({ projectId, canEdit, initialFunctionId }: UseRestApiClientOptions) {
  const { t } = useTranslation()
  const { query, functions } = useRestApiFunctions(projectId)
  // Chosen once on mount: the dialog opens with the function the user clicked.
  const [initial] = useState(() => {
    const found = toRestFunctions(query.data ?? []).find((item) => item.id === initialFunctionId)
    return {
      id: found?.id ?? null,
      draft: found ? draftFromDatasource(found.datasource) : emptyRestDraft(),
    }
  })
  const drafts = useRestRequestDraft(initial.draft)
  const { draft } = drafts
  const [selectedId, setSelectedId] = useState<string | null>(initial.id)
  const [baseline, setBaseline] = useState(() => persistedSnapshot(initial.draft))
  const [saveAsOpen, setSaveAsOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const saveMutation = useSaveRestFunction(projectId)
  const deleteMutation = useDeleteDatasource(projectId)
  const sendMutation = useSendRestRequest(projectId)

  const selected: RestFunction | null = functions.find((item) => item.id === selectedId) ?? null
  const varNames = useMemo(() => draftVarNames(draft), [draft])
  const urlFilled = draft.url.trim().length > 0
  const urlValid = isDraftUrlValid(draft.url)
  const headersInvalid = hasInvalidHeaders(draft.headers)
  const dirty = persistedSnapshot(draft) !== baseline
  const canSave = canEdit && urlValid && !headersInvalid
  const canSend = canSave && !sendMutation.isPending

  /** Opens a saved function, or an empty request when `fn` is null. Clears the previous response. */
  const loadFunction = (fn: RestFunction | null) => {
    const next = fn ? draftFromDatasource(fn.datasource) : emptyRestDraft()
    drafts.setDraft(next)
    setSelectedId(fn?.id ?? null)
    setBaseline(persistedSnapshot(next))
    sendMutation.reset()
    saveMutation.reset()
  }

  const send = () => {
    if (!canSend) return
    sendMutation.mutate(draftSendPayload(draft, varNames))
  }

  /** Saves into the open function; an unsaved request asks for a name first. */
  const save = () => {
    if (!canSave) return
    if (!selected) {
      setSaveAsOpen(true)
      return
    }
    saveMutation.mutate(
      { draft, existing: selected.datasource },
      {
        onSuccess: () => {
          setBaseline(persistedSnapshot(draft))
          toast.success(t('restApi.saved', { name: draft.name.trim() }))
        },
      },
    )
  }

  /** Saves the request as a new function with the given name (the open one, if any, stays as it was). */
  const saveAs = (values: { name: string; description: string }) => {
    if (!canSave || isNameTaken(functions, values.name)) return
    const next = { ...draft, name: values.name.trim(), description: values.description.trim() }
    saveMutation.mutate(
      { draft: next, existing: null },
      {
        onSuccess: (datasource) => {
          drafts.setDraft(next)
          setSelectedId(datasource.id)
          setBaseline(persistedSnapshot(next))
          setSaveAsOpen(false)
          toast.success(t('restApi.created', { name: next.name }))
        },
      },
    )
  }

  const remove = () => {
    if (!selected) return
    const name = selected.name
    deleteMutation.mutate(
      { id: selected.id },
      {
        onSuccess: () => {
          setConfirmDelete(false)
          loadFunction(null)
          toast.success(t('restApi.deleted', { name }))
        },
      },
    )
  }

  const sendError = sendMutation.error ? getErrorMessage(sendMutation.error, t('restApi.sendFailed')) : undefined
  const saveError = saveMutation.error ? getErrorMessage(saveMutation.error, t('restApi.sendFailed')) : undefined

  return {
    functions,
    functionsQuery: query,
    selected,
    selectedId,
    draft,
    drafts,
    varNames,
    snippet: buildScriptSnippet(selected?.name ?? draft.name, varNames, draft.vars),
    urlFilled,
    urlValid,
    headersInvalid,
    dirty,
    canSave,
    canSend,
    sending: sendMutation.isPending,
    saving: saveMutation.isPending,
    deleting: deleteMutation.isPending,
    result: sendMutation.data,
    sendError,
    saveError,
    saveAsOpen,
    setSaveAsOpen,
    confirmDelete,
    setConfirmDelete,
    loadFunction,
    send,
    save,
    saveAs,
    remove,
  }
}
