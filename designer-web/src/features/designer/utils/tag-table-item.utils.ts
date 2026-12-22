import type { TagListItem } from '@/features/tags/types'

/** A tag row of the tag manager. */
export interface TableTagItem {
  id: string
  datasourceId: string
  name: string
  type: string
  address?: string
  source: string
  externalId?: string
  access?: string | null
  unit?: string | null
}

export function normalizeDataType(rawType?: string | null): string {
  const t = (rawType || '').toLowerCase()
  if (t.includes('int')) return 'int'
  if (t.includes('bool')) return 'bool'
  if (t.includes('float') || t.includes('real')) return 'float'
  if (t.includes('str') || t.includes('text')) return 'string'
  if (t.includes('double')) return 'float'
  if (t.includes('json')) return 'json'
  return t || 'int'
}

export function typeLabel(type: string): string {
  const t = type.toLowerCase()
  if (t === 'boolean') return 'BOOL'
  if (t === 'real' || t === 'double') return 'FLOAT'
  if (t === 'str') return 'STRING'
  return type.toUpperCase()
}

export function formatTypeBadge(type: string): string {
  const normalized = normalizeDataType(type)
  return normalized.charAt(0).toUpperCase() + normalized.slice(1)
}

/** Connection tags are often named `<connection>.<path>`; the group header already shows the connection. */
export function tagShortName(name: string, source: string): string {
  const prefix = `${source}.`
  return name.startsWith(prefix) && name.length > prefix.length ? name.slice(prefix.length) : name
}

export function toTableItem(tag: TagListItem, source: string): TableTagItem {
  return {
    id: tag.id,
    datasourceId: tag.datasourceId,
    name: tag.name,
    type: normalizeDataType(tag.dataType),
    address: tag.address || undefined,
    source,
    externalId: tag.externalId,
    access: tag.access,
    unit: tag.unit,
  }
}

/** Hover text of a row: what the removed details panel used to show. */
export function tagRowTooltip(tag: TableTagItem): string {
  return [
    tag.name,
    `${typeLabel(tag.type)} · ${tag.access || 'READ_WRITE'}${tag.unit ? ` · ${tag.unit}` : ''}`,
    tag.source,
    tag.address,
    tag.externalId && tag.externalId !== tag.address ? tag.externalId : undefined,
  ]
    .filter(Boolean)
    .join('\n')
}
