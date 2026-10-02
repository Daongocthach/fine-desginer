import { describe, expect, it } from 'vitest'
import type { DesignerTag } from '@/features/widgets/types'
import { filterTags, getTagTypeCategory, tagLabel } from './tag-picker.utils'

function makeTags(count: number): DesignerTag[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `tag-${index}`,
    name: `Tag_${index}`,
    dataType: index % 3 === 0 ? 'FLOAT' : index % 3 === 1 ? 'BOOLEAN' : 'STRING',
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
  })

  it('filters by category when specified', () => {
    const tags = makeTags(30)
    const boolResult = filterTags(tags, '', 'BOOLEAN')
    expect(boolResult.items.every((t) => t.dataType === 'BOOLEAN')).toBe(true)
    expect(boolResult.total).toBe(10)

    const numResult = filterTags(tags, '', 'NUMBER')
    expect(numResult.items.every((t) => t.dataType === 'FLOAT')).toBe(true)
    expect(numResult.total).toBe(10)
  })
})

describe('getTagTypeCategory', () => {
  it('categorizes various data types correctly', () => {
    expect(getTagTypeCategory('FLOAT')).toBe('NUMBER')
    expect(getTagTypeCategory('Int32')).toBe('NUMBER')
    expect(getTagTypeCategory('Double')).toBe('NUMBER')
    expect(getTagTypeCategory('BOOL')).toBe('BOOLEAN')
    expect(getTagTypeCategory('Boolean')).toBe('BOOLEAN')
    expect(getTagTypeCategory('String')).toBe('STRING')
    expect(getTagTypeCategory('DateTime')).toBe('OTHER')
    expect(getTagTypeCategory(null)).toBe('OTHER')
  })
})

describe('tagLabel', () => {
  it('appends data type and address when present', () => {
    expect(tagLabel({ name: 'Temp', dataType: 'FLOAT', address: 'ns=2;s=T' })).toBe('Temp (FLOAT · ns=2;s=T)')
  })
})
