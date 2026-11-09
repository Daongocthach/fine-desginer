export interface CellColumn {
  key: string
  name?: string
  type?: string
}

export function cellTag(sourceName: string, key: string, column: CellColumn) {
  const address = `${encodeURIComponent(key)}/${encodeURIComponent(column.key)}`
  return {
    address,
    externalId: address,
    name: [sourceName, ...(key ? [key] : []), column.key]
      .join('.')
      .replace(/[^\p{L}\p{N}_.]/gu, '_')
      .slice(0, 150),
    dataType: column.type === 'number' ? 'Double' : column.type === 'boolean' ? 'Boolean' : 'String',
    access: 'READ',
  }
}
