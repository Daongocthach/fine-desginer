import { it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { createDesignerStore } from '../stores/designer.store'
import { duplicateWidgetInputs } from './widget-clipboard.utils'

const screen = { id: 's', projectId: 'p', name: 'M', width: 1200, height: 800 }
const w = (id: string, o: Partial<DesignerWidget> = {}): DesignerWidget => ({ id, type: 'TEXT', name: id, x: 0, y: 0, width: 50, height: 20, rotation: 0, zIndex: 0, config: {}, ...o })

it('probe', () => {
  const widgets = [
    w('cardA', { type: 'PANEL', x: 20, y: 20, width: 200, height: 150, zIndex: 1 }),
    w('a1', { parentWidgetId: 'cardA', x: 30, y: 40, zIndex: 2 }),
    w('a2', { parentWidgetId: 'cardA', x: 30, y: 80, zIndex: 3 }),
    w('cardB', { type: 'PANEL', x: 300, y: 20, width: 200, height: 150, zIndex: 4, config: { autoLayout: { mode: 'flex', direction: 'column', gap: 8, padding: 10 } } }),
    w('b1', { parentWidgetId: 'cardB', x: 310, y: 30, zIndex: 5 }),
    w('b2', { parentWidgetId: 'cardB', x: 310, y: 58, zIndex: 6 }),
  ]
  const store = createDesignerStore({ screen, widgets })
  const before = store.getState().widgets
  console.log('before', before.map((x) => [x.id, x.parentWidgetId ?? '-', x.x, x.y, x.width, x.height, x.zIndex].join(' ')).join('\n'))
  // marquee selects all (cards + children)
  const sel = before.map((x) => x.id)
  console.log('inputs', duplicateWidgetInputs(before, sel, 10, 's').map((x) => [x.name, x.parentWidgetId ? 'P' : '-', x.x, x.y].join(' ')).join('\n'))
  store.getState().actions.select(sel)
  const s = store.getState()
  s.actions.applyChanges({ add: duplicateWidgetInputs(s.widgets, s.selectedIds, 10, 's') })
  console.log('after', store.getState().widgets.map((x) => [x.name, x.id.slice(0, 6), (x.parentWidgetId ?? '-').slice(0, 6), x.x, x.y, x.width, x.height, x.zIndex].join(' ')).join('\n'))
})
