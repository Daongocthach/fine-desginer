import type { DatabaseQueryColumn } from '@/features/database-connections/types'

export function databaseCellTag(queryName: string, key: string, column: DatabaseQueryColumn) {
  const address = `${encodeURIComponent(key)}/${encodeURIComponent(column.key)}`
  return {
    address,
    externalId: address,
    name: [queryName, ...(key ? [key] : []), column.key]
      .join('.')
      .replace(/[^\p{L}\p{N}_.]/gu, '_')
      .slice(0, 150),
    dataType: column.type === 'number' ? 'Double' : column.type === 'boolean' ? 'Boolean' : 'String',
    access: 'READ',
  }
}
