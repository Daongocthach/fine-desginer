import { describe, expect, it } from 'vitest'
import type { DesignerTag, DesignerWidget } from '@/features/widgets/types'
import { createClipboardPayload, parseClipboardPayload, remapClipboardTags } from './widget-clipboard-payload.utils'

const tag = (id: string, name: string, address?: string): DesignerTag => ({ id, name, address })

const widget: DesignerWidget = {
  id: 'w1',
  type: 'TANK',
  x: 0,
  y: 0,
  width: 100,
  height: 100,
  rotation: 0,
  zIndex: 1,
  config: { series: [{ name: 'A', tagId: 'src-2' }] },
  bindings: [
    { property: 'value', tagId: 'src-1' },
    { property: 'alarm', tagId: 'src-3' },
  ],
  actions: [{ event: 'click', action: 'WRITE_TAG', target: 'src-1' }],
}

const sourceTags = [tag('src-1', 'Level', 'ns=2;s=Level'), tag('src-2', 'Temp', 'ns=2;s=Temp'), tag('src-3', 'Gone')]

describe('widget clipboard payload', () => {
  it('round-trips through text and rejects anything else', () => {
    const payload = createClipboardPayload([widget], sourceTags, { screenId: 's1', projectId: 'p1' })
    expect(Object.keys(payload.tags).sort()).toEqual(['src-1', 'src-2', 'src-3'])
    expect(parseClipboardPayload(JSON.stringify(payload))?.widgets).toHaveLength(1)
    expect(parseClipboardPayload('hello')).toBeNull()
    expect(parseClipboardPayload('{"fineDesignerClipboard":1,"widgets":[]}')).toBeNull()
  })

  it('maps tags to the target project by address, then name, and removes the rest', () => {
    const payload = createClipboardPayload([widget], sourceTags, { projectId: 'p1' })
    const target = [tag('dst-1', 'Renamed', 'ns=2;s=Level'), tag('dst-2', 'Temp', 'other')]
    const { widgets, unmatched } = remapClipboardTags(payload.widgets, payload.tags, target)

    expect(widgets[0].bindings).toEqual([
      { property: 'value', tagId: 'dst-1', config: undefined, transform: undefined },
    ])
    expect(widgets[0].config).toEqual({ series: [{ name: 'A', tagId: 'dst-2' }] })
    expect(widgets[0].actions?.[0].target).toBe('dst-1')
    expect(unmatched).toBe(1)
  })
})
