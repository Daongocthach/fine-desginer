import { useMutation, useQueryClient } from '@tanstack/react-query'
import { sendHttpApi } from '../services'
import { restApiKeys } from '../rest-api.keys'
import type { SendHttpApiPayload } from '../types/rest-api.types'

/**
 * Sends the request as typed (nothing is saved). A send can log in or save
 * variables, so the token status is read again once it ends.
 */
export function useSendRestRequest(projectId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationKey: restApiKeys.send(projectId),
    mutationFn: (payload: SendHttpApiPayload) => sendHttpApi(projectId, payload),
    onSettled: () => client.invalidateQueries({ queryKey: restApiKeys.variableValues(projectId) }),
  })
}
