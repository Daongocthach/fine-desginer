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
    // Key order and row timestamps of a reloaded design are not changes.
    const stored = {
      id: 'r',
      x: 1,
      config: { a: 1, b: 2 },
      updatedAt: '1',
      actions: [{ id: 'a', createdAt: '1' }],
    } as unknown as DesignerWidget
    const reloaded = {
      config: { b: 2, a: 1 },
      x: 1,
      id: 'r',
      updatedAt: '2',
      actions: [{ createdAt: '2', id: 'a' }],
    } as unknown as DesignerWidget
    expect(changedWidgetIds([stored], [reloaded])).toEqual([])
  })
})
