import { describe, expect, it } from 'vitest'
import type { DesignerTag } from '@/features/widgets/types'
import { filterTags, tagLabel } from './tag-picker.utils'

function makeTags(count: number): DesignerTag[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `tag-${index}`,
    name: `Tag_${index}`,
    dataType: index % 2 === 0 ? 'FLOAT' : 'BOOLEAN',
    address: `ns=2;s=Node${index}`,
  })) as DesignerTag[]
}

describe('filterTags', () => {
  it('caps rendered rows for large tag lists but reports the full total', () => {
    const { items, total } = filterTags(makeTags(1000), '')
    expect(items).toHaveLength(100)
    expect(total).toBe(1000)
  })

  it('matches name, address and data type case-insensitively', () => {
    const tags = makeTags(1000)
    expect(filterTags(tags, 'tag_999').items.map((tag) => tag.id)).toEqual(['tag-999'])
    expect(filterTags(tags, 'S=NODE42').items.map((tag) => tag.id)).toContain('tag-42')
    expect(filterTags(tags, 'boolean').total).toBe(500)
  })
})

describe('tagLabel', () => {
  it('appends data type and address when present', () => {
    expect(tagLabel({ name: 'Temp', dataType: 'FLOAT', address: 'ns=2;s=T' })).toBe('Temp (FLOAT · ns=2;s=T)')
  })
})
