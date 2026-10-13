import { describe, expect, it } from 'vitest'
import i18n from '@/i18n/config'
import { buildLayoutTemplate } from './layout-templates.utils'
import { instantiateSymbol } from './symbol.utils'
import { createInitialDesignerState, designerReducer } from '../stores/designer.reducer'
import { scadaSymbol, scadaSymbolUrl } from '@/features/widgets/utils/scada-symbols.utils'

const screen = { id: 's', width: 1680, height: 945 }

describe('template resizing', () => {
  it('shrinks every nested widget once and restores the document with undo/redo', () => {
    const widgets = instantiateSymbol(
      buildLayoutTemplate('pumpStationOverview', i18n.t, screen, 'light'),
      { x: 0, y: 0 },
      screen.id,
      1,
    )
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
