/**
 * `connectionId` that selects the project's runtime database (SQLite) as the
 * source of a DATA_TABLE or REPEATER. Matches the server's RUNTIME_DB_CONNECTION_ID.
 */
export const RUNTIME_DB_CONNECTION_ID = '00000000-0000-4000-8000-00000000da7a'

export function isRuntimeDbConnectionId(id: string | null | undefined): boolean {
  return id === RUNTIME_DB_CONNECTION_ID
}
