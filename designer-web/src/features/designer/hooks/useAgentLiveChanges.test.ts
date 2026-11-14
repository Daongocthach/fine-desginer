import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { changedWidgetIds } from './useAgentLiveChanges'

const widget = (id: string, text = 'A') => ({ id, config: { text } }) as unknown as DesignerWidget

describe('changedWidgetIds', () => {
  it('lists added and changed widgets, not unchanged or removed ones', () => {
    const same = widget('same')
    const before = [same, widget('edited'), widget('removed')]
    const after = [same, widget('edited', 'B'), widget('added'), { ...widget('copy') }]
    expect(changedWidgetIds(before, after)).toEqual(['edited', 'added', 'copy'])
    expect(changedWidgetIds([widget('x')], [widget('x')])).toEqual([])
  })
})
