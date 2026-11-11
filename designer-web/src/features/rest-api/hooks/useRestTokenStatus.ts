import { useQuery } from '@tanstack/react-query'
import { readProjectVariable } from '@/features/variables/services'
import { restApiKeys } from '../rest-api.keys'

/** Current value of an internal variable, read as the designer does (`ctx.getVar` on the canvas). */
export function useRestTokenStatus(projectId: string, variable: string | undefined) {
  const name = variable?.trim() ?? ''
  return useQuery({
    queryKey: restApiKeys.variableValue(projectId, name),
    queryFn: async () => (await readProjectVariable(projectId, { name, consumer: 'designer' })).value,
    enabled: Boolean(projectId) && name !== '',
    retry: false,
    staleTime: 0,
  })
}
