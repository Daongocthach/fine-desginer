import { describe, expect, it } from 'vitest'
import { mergeInvalidations, projectChangeInvalidations } from './project-changes.utils'

const keys = (list: ReturnType<typeof projectChangeInvalidations>) => list.map((item) => item.queryKey)

describe('projectChangeInvalidations', () => {
  it('refetches the pending MCP draft of the changed screen', () => {
    expect(keys(projectChangeInvalidations({ scope: 'agent-drafts', screenId: 's2' }, 'p1', 's1'))).toEqual([
      ['designer-agent', 'mcp-draft', 's2'],
    ])
  })

  it('leaves design changes of the open screen to collaboration', () => {
    expect(keys(projectChangeInvalidations({ scope: 'design', screenId: 's1' }, 'p1', 's1'))).toEqual([
      ['screens', 'project', 'p1'],
    ])
  })

  it('refetches another screen whose design changed', () => {
    expect(keys(projectChangeInvalidations({ scope: 'design', screenId: 's2' }, 'p1', 's1'))).toEqual(
      expect.arrayContaining([
        ['screens', 'detail', 's2'],
        ['widgets', 'screen', 's2'],
      ]),
    )
  })

  it('refetches tags with datasources, and texts of the open screen with localization', () => {
    expect(keys(projectChangeInvalidations({ scope: 'datasources', screenId: null }, 'p1', 's1'))).toContainEqual([
      'tags',
      'project',
      'p1',
    ])
    expect(keys(projectChangeInvalidations({ scope: 'localization', screenId: null }, 'p1', 's1'))).toContainEqual([
      'screens',
      'detail',
      's1',
    ])
  })

  it('merges duplicates, keeping prefix invalidations over exact ones', () => {
    const merged = mergeInvalidations([[{ queryKey: ['a'], exact: true }], [{ queryKey: ['a'] }, { queryKey: ['b'] }]])
    expect(merged).toEqual([{ queryKey: ['a'] }, { queryKey: ['b'] }])
  })
})
