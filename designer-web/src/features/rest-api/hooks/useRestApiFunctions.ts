import { useMemo } from 'react'
import { useProjectDatasources } from '@/features/datasources/hooks/useDatasources'
import { toRestFunctions } from '../utils/rest-api-function.utils'

/** Saved requests of the project, sorted by name. Shares the datasource cache, so tags stay in step. */
export function useRestApiFunctions(projectId: string) {
  const query = useProjectDatasources(projectId)
  const functions = useMemo(() => toRestFunctions(query.data ?? []), [query.data])
  return { query, functions }
}
