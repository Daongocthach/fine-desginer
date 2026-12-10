import { describe, expect, it } from 'vitest'
import { createTextTemplate } from '@/features/widgets/utils/text-template'
import { resolveWidgetTagRefs, shortTagDisplayName, widgetAttachedTagIds } from './widget-tag-refs.utils'

describe('widgetAttachedTagIds', () => {
  it('collects unique tag IDs from bindings, text templates, and write actions in priority order', () => {
    const ids = widgetAttachedTagIds({
      bindings: [
        { property: 'value', tagId: 'tag-1', bindingType: 'WRITE' },
        { property: 'color', tagId: 'tag-2', bindingType: 'READ' },
      ],
      config: {
        textTemplate: createTextTemplate('{{temp}}', [{ alias: 'temp', tagId: 'tag-3' }]),
      },
      actions: [
        { event: 'CLICK', action: 'WRITE_TAG', target: 'tag-4' },
        { event: 'CLICK', action: 'WRITE_TAG', target: 'tag-1' },
      ],
    })

    expect(ids).toEqual(['tag-1', 'tag-2', 'tag-3', 'tag-4'])
  })

  it('returns empty array when widget is null or has no tags', () => {
    expect(widgetAttachedTagIds(null)).toEqual([])
    expect(widgetAttachedTagIds({ bindings: [], config: {}, actions: [] })).toEqual([])
  })
})

describe('resolveWidgetTagRefs', () => {
  it('resolves tag names and builds short display names', () => {
    const refs = resolveWidgetTagRefs(
      { bindings: [{ property: 'value', tagId: 't1', bindingType: 'READ' }], config: {} },
      [{ id: 't1', name: 'PLC1.Tank01.Temperature' }],
    )
    expect(refs).toEqual([{ id: 't1', name: 'PLC1.Tank01.Temperature', shortName: 'Temperature' }])
  })

  it('falls back to tagId when tag metadata is not loaded', () => {
    expect(shortTagDisplayName('Temp')).toBe('Temp')
    const refs = resolveWidgetTagRefs({
      bindings: [{ property: 'value', tagId: 't-missing', bindingType: 'READ' }],
      config: {},
    })
    expect(refs).toEqual([{ id: 't-missing', name: 't-missing', shortName: 't-missing' }])
  })
})
