import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import {
  detachSymbolInstance,
  instantiateLinkedSymbol,
  outdatedInstances,
  symbolInstanceOf,
  updateSymbolInstance,
} from './linked-symbol.utils'
import type { SymbolDefinition } from './symbol.utils'
import { replaceTagInWidgets } from './tag-replace.utils'

const TAG = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'

const v1: SymbolDefinition = {
  width: 100,
  height: 50,
  widgets: [
    {
      id: 'card',
      type: 'PANEL',
      x: 0,
      y: 0,
      width: 100,
      height: 50,
      rotation: 0,
      zIndex: 0,
      config: {},
      bindings: [],
      actions: [],
    },
    {
      id: 'value',
      type: 'NUMERIC_VALUE',
      parentWidgetId: 'card',
      x: 10,
      y: 10,
      width: 80,
      height: 30,
      rotation: 0,
      zIndex: 1,
      config: { label: 'v1' },
      bindings: [{ property: 'value', tagId: TAG, bindingType: 'READ' }],
      actions: [],
    },
  ],
}

const toWidgets = (inputs: ReturnType<typeof instantiateLinkedSymbol>): DesignerWidget[] =>
  inputs.map((input) => ({
    id: input.id!,
    type: input.type,
    parentWidgetId: input.parentWidgetId,
    x: input.x ?? 0,
    y: input.y ?? 0,
    width: input.width ?? 0,
    height: input.height ?? 0,
    rotation: input.rotation ?? 0,
    zIndex: input.zIndex ?? 0,
    config: input.config ?? {},
    bindings: input.bindings,
    actions: input.actions,
  }))

describe('linked components', () => {
  const inserted = toWidgets(
    instantiateLinkedSymbol(
      v1,
      { x: 200, y: 100 },
      's',
      5,
      { slotTags: { [TAG]: OTHER } },
      { symbolId: 'sym', revision: 1 },
    ),
  )

  it('links every inserted widget to one copy of the component', () => {
    const refs = inserted.map(symbolInstanceOf)
    expect(new Set(refs.map((ref) => ref?.id)).size).toBe(1)
    expect(refs.map((ref) => ref?.local)).toEqual(['card', 'value'])
    expect(refs[0]?.slotTags).toEqual({ [TAG]: OTHER })
    expect(inserted[1].bindings?.[0].tagId).toBe(OTHER)
  })

  it('updates a copy to a newer revision in place, with its tags and ids', () => {
    const instanceId = symbolInstanceOf(inserted[0])!.id
    expect(outdatedInstances(inserted, [{ id: 'sym', revision: 2 }]).get(instanceId)?.latest).toBe(2)
    const v2: SymbolDefinition = {
      ...v1,
      widgets: v1.widgets.map((item) => (item.id === 'value' ? { ...item, config: { label: 'v2' } } : item)),
    }
    const moved = inserted.map((item) => ({ ...item, x: item.x + 50 }))
    const changes = updateSymbolInstance(moved, instanceId, v2, { symbolId: 'sym', revision: 2 }, 's')!
    expect(changes.remove.sort()).toEqual(inserted.map((item) => item.id).sort())
    const value = changes.add.find((item) => symbolInstanceOf({ config: item.config ?? {} })?.local === 'value')!
    expect(value.id).toBe(inserted[1].id)
    expect(value.config?.label).toBe('v2')
    expect(value.x).toBe(inserted[1].x + 50)
    expect(value.bindings?.[0].tagId).toBe(OTHER)
    expect(symbolInstanceOf({ config: value.config ?? {} })?.revision).toBe(2)
  })

  it('unlinks a copy', () => {
    const instanceId = symbolInstanceOf(inserted[0])!.id
    const patches = detachSymbolInstance(inserted, instanceId)
    expect(patches).toHaveLength(2)
    expect(patches[0].patch.config).not.toHaveProperty('symbolInstance')
  })

  it('replaces a tag on the screen, including the tags a linked copy is updated with', () => {
    const result = replaceTagInWidgets(inserted, OTHER, TAG)
    expect(result.changed).toBe(2)
    expect(result.widgets[1].bindings?.[0].tagId).toBe(TAG)
    expect(symbolInstanceOf(result.widgets[0])?.slotTags).toEqual({ [TAG]: TAG })
  })
})
