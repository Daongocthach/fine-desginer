import { describe, expect, it } from 'vitest'
import { instantiateSymbol, type SymbolDefinition } from './symbol.utils'
import { createInitialDesignerState, designerReducer } from '../stores/designer.reducer'
import { scadaSymbol, scadaSymbolUrl } from '@/features/widgets/utils/scada-symbols.utils'

const screen = { id: 's', width: 1680, height: 945 }

const item = (
  id: string,
  type: string,
  parentWidgetId: string | null,
  rect: { x: number; y: number; width: number; height: number },
  config: Record<string, unknown> = {},
) => ({
  id,
  type,
  name: id,
  parentWidgetId,
  ...rect,
  rotation: 0,
  zIndex: 0,
  visible: true,
  config,
  bindings: [],
  actions: [],
})

/** A template block whose children scale with it, like an inserted layout template. */
const block = {
  width: 800,
  height: 400,
  widgets: [
    item('r', 'PANEL', null, { x: 0, y: 0, width: 800, height: 400 }, { scaleTemplateChildren: true }),
    item('a', 'TEXT', 'r', { x: 20, y: 20, width: 400, height: 40 }, { fontSize: 24 }),
    item('b', 'PANEL', 'r', { x: 40, y: 100, width: 300, height: 200 }),
    item('c', 'TEXT', 'b', { x: 60, y: 140, width: 200, height: 60 }, { fontSize: 32 }),
  ],
} as unknown as SymbolDefinition

describe('template resizing', () => {
  it('shrinks every nested widget once and restores the document with undo/redo', () => {
    const widgets = instantiateSymbol(block, { x: 0, y: 0 }, screen.id, 1)
    const initial = designerReducer(createInitialDesignerState({ screen, widgets: [] }), {
      type: 'add-widgets',
      widgets,
    })
    const root = initial.widgets.find((widget) => !widget.parentWidgetId)!
    const resized = designerReducer(initial, {
      type: 'update-widget',
      id: root.id,
      patch: { width: root.width / 2, height: root.height / 2 },
    })
    for (const old of initial.widgets.filter((widget) => widget.id !== root.id)) {
      const next = resized.widgets.find((widget) => widget.id === old.id)!
      expect(Math.abs(next.x - old.x / 2)).toBeLessThanOrEqual(2)
      expect(Math.abs(next.y - old.y / 2)).toBeLessThanOrEqual(2)
      expect(Math.abs(next.width - Math.max(1, old.width / 2))).toBeLessThanOrEqual(2)
      expect(Math.abs(next.height - Math.max(1, old.height / 2))).toBeLessThanOrEqual(2)
      if (typeof old.config.fontSize === 'number') expect(next.config.fontSize).toBe(old.config.fontSize / 2)
    }
    const undone = designerReducer(resized, { type: 'undo' })
    expect(undone.widgets).toEqual(initial.widgets)
    expect(designerReducer(undone, { type: 'redo' }).widgets).toEqual(resized.widgets)
  })
  it.each(['template-motor-pump', 'template-water-tank', 'template-raw-water-basin'])('ships %s in SVG SCADA', (id) => {
    expect(scadaSymbol(id)).toBeDefined()
    expect(scadaSymbolUrl(id)).toBeTruthy()
  })
})
