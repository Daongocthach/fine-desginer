import { useMutation } from '@tanstack/react-query'
import { sendHttpApi } from '../services'
import { restApiKeys } from '../rest-api.keys'
import type { SendHttpApiPayload } from '../types/rest-api.types'

/** Sends the request as typed (nothing is saved). */
export function useSendRestRequest(projectId: string) {
  return useMutation({
    mutationKey: restApiKeys.send(projectId),
    mutationFn: (payload: SendHttpApiPayload) => sendHttpApi(projectId, payload),
  })
}
