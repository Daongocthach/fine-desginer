import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import type { DesignerSnapshot } from '../types'
import {
  applyDesignChanges,
  changedKeys,
  configKey,
  diffDocument,
  fieldKey,
  screenKey,
  withoutPending,
} from './collaboration.utils'

const widget = (id: string, patch: Partial<DesignerWidget> = {}): DesignerWidget => ({
  id,
  type: 'TEXT',
  name: id,
  x: 0,
  y: 0,
  width: 100,
  height: 40,
  rotation: 0,
  zIndex: 0,
  config: { text: id, color: '#000' },
  ...patch,
})

const screen = { id: 's1', projectId: 'p1', width: 800, height: 600, background: '#fff', designVersion: 3 }

describe('collaboration utils', () => {
  it('diffs a document field by field and applying the diff reproduces it', () => {
    const a = widget('a')
    const b = widget('b')
    const c = widget('c', { parentWidgetId: 'b' })
    const before: DesignerSnapshot = { screen, widgets: [a, b, c] }
    const movedA = { ...a, x: 50, config: { text: 'A' } }
    const added = widget('d')
    const after: DesignerSnapshot = {
      screen: { ...screen, background: '#000', designVersion: 4 },
      widgets: [movedA, b, added].filter((item) => item.id !== 'b').concat(),
    }

    const changes = diffDocument(before, after)
    expect(changes).toEqual({
      add: [added],
      patches: [{ id: 'a', fields: { x: 50 }, config: { text: 'A' }, configRemoved: ['color'] }],
      remove: ['b', 'c'],
      // designVersion is local bookkeeping, not shared.
      screen: { background: '#000' },
    })
    const applied = applyDesignChanges(before, changes!)
    expect(applied.widgets).toEqual([movedA, added])
    expect(applied.screen).toEqual({ ...screen, background: '#000' })
  })

  it('reports nothing when only untouched widgets are copied', () => {
    const before: DesignerSnapshot = { screen, widgets: [widget('a')] }
    expect(diffDocument(before, { screen, widgets: [...before.widgets] })).toBeNull()
  })

  it('removes nested widgets with their parent and keeps untouched widgets by identity', () => {
    const keep = widget('keep')
    const parent = widget('p')
    const child = widget('child', { parentWidgetId: 'p' })
    const result = applyDesignChanges({ screen, widgets: [keep, parent, child] }, { remove: ['p'] })
    expect(result.widgets).toHaveLength(1)
    expect(result.widgets[0]).toBe(keep)
  })

  it('keeps unacknowledged local values over relayed ones', () => {
    const changes = {
      patches: [{ id: 'a', fields: { x: 5, y: 6 }, config: { text: 'remote', color: 'red' } }],
      screen: { background: '#111', width: 900 },
    }
    const pending = new Set([fieldKey('a', 'x'), configKey('a', 'text'), screenKey('width')])
    expect(withoutPending(changes, pending)).toEqual({
      patches: [{ id: 'a', fields: { y: 6 }, config: { color: 'red' } }],
      screen: { background: '#111' },
    })
    expect(changedKeys(changes)).toEqual(
      expect.arrayContaining([fieldKey('a', 'x'), configKey('a', 'color'), screenKey('background')]),
    )
  })

  it('never lets pending values block a removal', () => {
    expect(withoutPending({ remove: ['a'] }, new Set([fieldKey('a', 'x')]))).toEqual({ remove: ['a'] })
  })
})
