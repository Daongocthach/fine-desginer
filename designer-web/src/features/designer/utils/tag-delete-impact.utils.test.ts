import { describe, expect, it } from 'vitest'
import type { TagUsage } from '../services/tag-usages.service'
import { tagDeleteImpact } from './tag-delete-impact.utils'

const usage = (patch: Partial<TagUsage>): TagUsage => ({
  tagId: 'tag-a',
  kind: 'binding',
  screenId: 's1',
  screenName: 'Main',
  widgetId: 'w1',
  widgetName: 'Speed',
  detail: 'value',
  ...patch,
})

describe('tagDeleteImpact', () => {
  it('counts the bindings that are removed and the other references that become broken', () => {
    const report = {
      usages: [
        usage({}),
        usage({ widgetId: 'w2', screenId: 's2' }),
        usage({ kind: 'formula', detail: 'color.a' }),
        usage({ kind: 'handler', screenId: null, widgetId: null }),
        usage({ tagId: 'tag-b' }),
      ],
      broken: [],
      unusedTagIds: [],
    }
    expect(tagDeleteImpact(report, 'TAG-A')).toEqual({ total: 4, screens: 2, bindings: 2, others: 2 })
  })

  it('reports nothing for an unused tag', () => {
    expect(tagDeleteImpact({ usages: [], broken: [], unusedTagIds: ['tag-a'] }, 'tag-a')).toEqual({
      total: 0,
      screens: 0,
      bindings: 0,
      others: 0,
    })
  })
})
