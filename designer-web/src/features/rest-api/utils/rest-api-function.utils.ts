import type { Datasource } from '@/features/datasources/types'
import type { RestFunction } from '../types/rest-api.types'
import { toRestMethod } from './rest-api-draft.utils'

/** The saved requests among the project's datasources, by name. */
export function toRestFunctions(datasources: readonly Datasource[]): RestFunction[] {
  return datasources
    .filter((datasource) => datasource.type === 'HTTP_API')
    .map((datasource) => {
      const config = datasource.config ?? {}
      return {
        id: datasource.id,
        name: datasource.name,
        description: typeof config.description === 'string' ? config.description : '',
        method: toRestMethod(config.method),
        url: typeof config.url === 'string' ? config.url : '',
        datasource,
      }
    })
    .sort((left, right) => left.name.localeCompare(right.name))
}

/** Case-insensitive match on the name or the URL. */
export function filterRestFunctions(items: readonly RestFunction[], search: string): RestFunction[] {
  const query = search.trim().toLowerCase()
  if (!query) return [...items]
  return items.filter((item) => item.name.toLowerCase().includes(query) || item.url.toLowerCase().includes(query))
}

/** A name is taken when another saved request already has it (exact match, as the server compares). */
export function isNameTaken(items: readonly RestFunction[], name: string, exceptId?: string): boolean {
  const trimmed = name.trim()
  return items.some((item) => item.id !== exceptId && item.name === trimmed)
}
