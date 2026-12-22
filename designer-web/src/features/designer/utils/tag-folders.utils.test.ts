import { describe, expect, it } from 'vitest'
import { buildTagTree, tagFolderKey, tagLeafName } from './tag-folders.utils'

describe('tag folders', () => {
  it('derives a folder from paths, numbered prefixes and underscores', () => {
    expect(tagFolderKey('Line1.Speed')).toBe('Line1')
    expect(tagFolderKey('Line1/Speed')).toBe('Line1')
    expect(tagFolderKey('sET1Applied')).toBe('sET1')
    expect(tagFolderKey('Line2_Speed')).toBe('Line2')
    expect(tagFolderKey('pump_on')).toBe('pump')
    expect(tagFolderKey('Temperature')).toBeUndefined()
    expect(tagFolderKey('Tag1')).toBeUndefined()
    expect(tagFolderKey('.hidden')).toBeUndefined()
  })

  it('strips the folder and separators from the leaf name', () => {
    expect(tagLeafName('sET1Applied', 'sET1')).toBe('Applied')
    expect(tagLeafName('Line1.Speed', 'Line1')).toBe('Speed')
    expect(tagLeafName('pump_on', 'pump')).toBe('on')
  })

  it('groups tags of two or more under a folder, in list order', () => {
    const tree = buildTagTree(['sandcore_token', 'sET1Applied', 'sET1Layout', 'SET2Applied', 'set2Mold'])
    expect(tree).toEqual([
      { kind: 'tag', position: 0, label: 'sandcore_token' },
      {
        kind: 'folder',
        key: 'set1',
        name: 'sET1',
        tags: [
          { kind: 'tag', position: 1, label: 'Applied' },
          { kind: 'tag', position: 2, label: 'Layout' },
        ],
      },
      {
        kind: 'folder',
        key: 'set2',
        name: 'SET2',
        tags: [
          { kind: 'tag', position: 3, label: 'Applied' },
          { kind: 'tag', position: 4, label: 'Mold' },
        ],
      },
    ])
  })

  it('keeps a flat list when folders would not help', () => {
    expect(buildTagTree(['Alpha', 'Beta'])).toBeUndefined()
    expect(buildTagTree(['Line1.A', 'Line1.B'])).toBeUndefined()
    expect(buildTagTree([])).toBeUndefined()
  })
})
