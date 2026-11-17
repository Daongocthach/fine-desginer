import { useMutation, useQueryClient } from '@tanstack/react-query'
import { datasourceKeys } from '@/features/datasources/datasources.keys'
import { createDatasource, updateDatasource } from '@/features/datasources/services'
import type { Datasource } from '@/features/datasources/types'
import { tagKeys } from '@/features/tags/tags.keys'
import { draftHttpConfig } from '../utils/rest-api-draft.utils'
import { restApiKeys } from '../rest-api.keys'
import type { RestDraft } from '../types/rest-api.types'
import { randomUuid } from '@/utils/uuid.utils'

export interface SaveRestFunctionInput {
  draft: RestDraft
  /** The function being updated, or null to create a new one. */
  existing: Datasource | null
}

/** Creates or updates a saved request (an HTTP_API datasource). Name clashes come back as a 409. */
export function useSaveRestFunction(projectId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ draft, existing }: SaveRestFunctionInput): Promise<Datasource> => {
      const payload = { name: draft.name.trim(), type: 'HTTP_API', config: draftHttpConfig(draft, existing?.config) }
      return existing
        ? updateDatasource(projectId, existing.id, payload)
        : createDatasource(projectId, { ...payload, externalId: randomUuid() })
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: restApiKeys.project(projectId) }),
        client.invalidateQueries({ queryKey: datasourceKeys.project(projectId) }),
        client.invalidateQueries({ queryKey: tagKeys.project(projectId) }),
      ])
    },
  })
}
