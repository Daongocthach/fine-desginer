/**
 * `connectionId` of a DATA_TABLE or REPEATER that reads the project's runtime
 * database (SQLite `runtime.db`) instead of a saved database connection. Not a
 * real connection row: the server routes its queries to the runtime database.
 */
export const RUNTIME_DB_CONNECTION_ID = '00000000-0000-4000-8000-00000000da7a';

export function isRuntimeDbConnection(connectionId: string): boolean {
  return connectionId === RUNTIME_DB_CONNECTION_ID;
}
