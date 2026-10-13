import { describe, expect, it } from 'vitest'
import i18n from '@/i18n/config'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import { normalizeWidget } from '@/features/widgets/utils/widget-model.utils'
import { LAYOUT_TEMPLATES, layoutTemplateSize } from '../constants/layout-templates.constants'
import { createInitialDesignerState, designerReducer } from '../stores/designer.reducer'
import { applyAutoLayout, layoutItemPatchForResize, parseTrackList } from './auto-layout.utils'
import { buildLayoutTemplate } from './layout-templates.utils'

const SCREEN = { width: 1000, height: 600 }

function make(
  id: string,
  geometry: { x: number; y: number; width: number; height: number },
  config: WidgetConfig = {},
  parentWidgetId: string | null = null,
  type = 'TEXT',
): DesignerWidget {
  return normalizeWidget({ id, screenId: 's', type, name: id, parentWidgetId, ...geometry, config })
}

function rectOf(widgets: DesignerWidget[], id: string) {
  const widget = widgets.find((item) => item.id === id)
  return widget && { x: widget.x, y: widget.y, width: widget.width, height: widget.height }
}

describe('applyAutoLayout', () => {
  it('returns the same array when no widget uses auto layout', () => {
    const widgets = [make('a', { x: 10, y: 10, width: 50, height: 50 })]
    expect(applyAutoLayout(widgets, SCREEN)).toBe(widgets)
  })

  it('shares the free space of a flex row between fill children, in reading order', () => {
    const widgets = [
      make(
        'row',
        { x: 0, y: 0, width: 400, height: 100 },
        { autoLayout: { mode: 'flex', gap: 10, padding: 10 } },
        null,
        'PANEL',
      ),
      // Listed out of order: the order comes from the position.
      make('b', { x: 200, y: 0, width: 50, height: 30 }, { layoutItem: { width: 'fill' } }, 'row'),
      make('a', { x: 0, y: 0, width: 80, height: 30 }, {}, 'row'),
      make('c', { x: 300, y: 0, width: 50, height: 30 }, { layoutItem: { width: 'fill', height: 'fill' } }, 'row'),
    ]
    const result = applyAutoLayout(widgets, SCREEN)
    expect(rectOf(result, 'a')).toEqual({ x: 10, y: 10, width: 80, height: 30 })
    // 400 - 2*10 padding - 80 fixed - 2*10 gaps = 280 shared by b and c.
    expect(rectOf(result, 'b')).toEqual({ x: 100, y: 10, width: 140, height: 30 })
    expect(rectOf(result, 'c')).toEqual({ x: 250, y: 10, width: 140, height: 80 })
  })

  it('wraps fill children with a min width onto new lines when the container gets narrower', () => {
    const cards = (width: number) => [
      make(
        'wall',
        { x: 0, y: 0, width, height: 400 },
        { autoLayout: { mode: 'flex', wrap: true, gap: 10 } },
        null,
        'PANEL',
      ),
      ...[0, 1, 2, 3].map((index) =>
        make(
          `c${index}`,
          { x: index * 10, y: index * 10, width: 100, height: 100 },
          { layoutItem: { width: 'fill', minWidth: 200 } },
          'wall',
        ),
      ),
    ]
    const wide = applyAutoLayout(cards(860), SCREEN)
    expect(wide.filter((widget) => widget.id.startsWith('c')).map((widget) => widget.y)).toEqual([0, 0, 0, 0])
    const narrow = applyAutoLayout(cards(430), SCREEN)
    expect(
      narrow.filter((widget) => widget.id.startsWith('c')).map((widget) => [widget.x, widget.y, widget.width]),
    ).toEqual([
      [0, 0, 210],
      [220, 0, 210],
      [0, 110, 210],
      [220, 110, 210],
    ])
  })

  it('places grid children in fr/px tracks with spans', () => {
    const widgets = [
      make(
        'grid',
        { x: 100, y: 50, width: 420, height: 220 },
        { autoLayout: { mode: 'grid', columns: ['1fr', '1fr', '100px'], gap: 10 } },
        null,
        'PANEL',
      ),
      make('a', { x: 100, y: 50, width: 10, height: 10 }, {}, 'grid'),
      make('b', { x: 120, y: 50, width: 10, height: 10 }, { layoutItem: { columnSpan: 2 } }, 'grid'),
      make('c', { x: 100, y: 200, width: 10, height: 10 }, {}, 'grid'),
    ]
    const result = applyAutoLayout(widgets, SCREEN)
    // Columns: (420 - 100 - 20) / 2 = 150 each, then 100px. Rows: (220 - 10) / 2 = 105.
    expect(rectOf(result, 'a')).toEqual({ x: 100, y: 50, width: 150, height: 105 })
    expect(rectOf(result, 'b')).toEqual({ x: 260, y: 50, width: 260, height: 105 })
    expect(rectOf(result, 'c')).toEqual({ x: 100, y: 165, width: 150, height: 105 })
  })

  it('stretches fill widgets outside auto layout over the screen and moves free children along', () => {
    const widgets = [
      make(
        'root',
        { x: 40, y: 40, width: 300, height: 200 },
        { layoutItem: { width: 'fill', height: 'fill' } },
        null,
        'PANEL',
      ),
      make('child', { x: 60, y: 70, width: 20, height: 20 }, {}, 'root'),
    ]
    const result = applyAutoLayout(widgets, SCREEN)
    expect(rectOf(result, 'root')).toEqual({ x: 0, y: 0, width: 1000, height: 600 })
    expect(rectOf(result, 'child')).toEqual({ x: 20, y: 30, width: 20, height: 20 })
  })

  it('runs after document edits, so resizing a container re-arranges its children', () => {
    const initial = createInitialDesignerState({
      screen: { id: 's', projectId: 'p', name: 'S', width: 1000, height: 600 } as never,
      widgets: [
        make('row', { x: 0, y: 0, width: 400, height: 100 }, { autoLayout: { mode: 'flex' } }, null, 'PANEL'),
        make('a', { x: 0, y: 0, width: 100, height: 100 }, { layoutItem: { width: 'fill' } }, 'row'),
        make('b', { x: 200, y: 0, width: 100, height: 100 }, { layoutItem: { width: 'fill' } }, 'row'),
      ],
    })
    const next = designerReducer(initial, { type: 'update-widget', id: 'row', patch: { width: 600 } })
    expect(rectOf(next.widgets, 'a')?.width).toBe(300)
    expect(rectOf(next.widgets, 'b')).toMatchObject({ x: 300, width: 300 })
  })
})

describe('layoutItemPatchForResize', () => {
  it('turns a resized fill axis into fixed', () => {
    const parent = make('row', { x: 0, y: 0, width: 400, height: 100 }, { autoLayout: { mode: 'flex' } }, null, 'PANEL')
    const child = make('a', { x: 0, y: 0, width: 100, height: 50 }, { layoutItem: { width: 'fill' } }, 'row')
    expect(layoutItemPatchForResize(child, parent, { width: 150, height: 50 })).toEqual({
      layoutItem: { width: 'fixed' },
    })
    expect(layoutItemPatchForResize(child, parent, { width: 100, height: 80 })).toBeNull()
  })
})

describe('parseTrackList', () => {
  it('keeps valid fr/px tracks and turns bare numbers into px', () => {
    expect(parseTrackList('1fr, 2fr 240 abc 10px')).toEqual(['1fr', '2fr', '240px', '10px'])
  })
})

describe('buildLayoutTemplate', () => {
  it.each(LAYOUT_TEMPLATES.map((template) => [template.key, template] as const))(
    '%s builds a binding-free template inside its bounds',
    (key, template) => {
      const size = template.fullScreen ? { width: 1280, height: 720 } : template.size
      const definition = buildLayoutTemplate(key, i18n.t, size)
      expect(definition.widgets.length).toBeGreaterThan(0)
      const ids = new Set(definition.widgets.map((widget) => widget.id))
      for (const widget of definition.widgets) {
        expect(widget.bindings).toEqual([])
        // Only popup openers, pointing at a popup of the same template.
        for (const action of widget.actions ?? []) {
          expect(action.action).toBe('OPEN_POPUP')
          expect(ids.has(action.target as string)).toBe(true)
        }
        expect(widget.x).toBeGreaterThanOrEqual(0)
        expect(widget.y).toBeGreaterThanOrEqual(0)
        expect(widget.x + widget.width).toBeLessThanOrEqual(size.width)
        expect(widget.y + widget.height).toBeLessThanOrEqual(size.height)
      }
      // Every child stays inside its parent.
      const byId = new Map(definition.widgets.map((widget) => [widget.id, widget]))
      for (const widget of definition.widgets) {
        const parent = widget.parentWidgetId ? byId.get(widget.parentWidgetId) : undefined
        if (!parent) continue
        expect(widget.x).toBeGreaterThanOrEqual(parent.x)
        expect(widget.y).toBeGreaterThanOrEqual(parent.y)
        expect(widget.x + widget.width).toBeLessThanOrEqual(parent.x + parent.width)
        expect(widget.y + widget.height).toBeLessThanOrEqual(parent.y + parent.height)
      }
    },
  )

  it.each([360, 600, 900, 1680, 1920])('fits the header at %s px in both themes and all locales', (width) => {
    const size = layoutTemplateSize('appHeader', { width, height: 1080 })
    for (const language of ['vi', 'en', 'zh']) {
      for (const theme of ['light', 'dark'] as const) {
        const definition = buildLayoutTemplate('appHeader', i18n.getFixedT(language), size, theme)
        for (const widget of definition.widgets) {
          expect([
            'PANEL',
            'GROUP',
            'TEXT',
            'ICON',
            'IMAGE',
            'ELLIPSE',
            'NUMERIC_VALUE',
            'INDICATOR',
            'DATETIME',
          ]).toContain(widget.type)
          expect(widget.x).toBeGreaterThanOrEqual(0)
          expect(widget.y).toBeGreaterThanOrEqual(0)
          expect(widget.x + widget.width).toBeLessThanOrEqual(width)
          expect(widget.y + widget.height).toBeLessThanOrEqual(size.height)
          if (widget.type === 'TEXT') {
            expect(widget.config?.wrap).toBe(true)
            expect(widget.height).toBeGreaterThanOrEqual(Number(widget.config?.fontSize))
          }
        }
        // The title always stays; the right cluster drops what does not fit next to it.
        expect(definition.widgets.some((w) => w.name === 'Title')).toBe(true)
        expect(definition.widgets.some((w) => w.type === 'ELLIPSE' && w.name?.endsWith('status'))).toBe(width >= 1400)
      }
    }
  })

  it.each(['leftSidebar', 'rightSidebar'] as const)('%s follows screen size with an anchored sidebar', (key) => {
    const definition = buildLayoutTemplate(key, i18n.t, { width: 1920, height: 1080 }, 'dark')
    const widgets = definition.widgets.map((widget) => normalizeWidget({ ...widget, screenId: 's' }))
    for (const width of [1920, 900, 600, 360]) {
      const result = applyAutoLayout(widgets, { width, height: 720 })
      const sidebar = result.find((widget) => widget.name === 'Sidebar')!
      expect(sidebar.width).toBe(188)
      expect(sidebar.height).toBe(720)
      expect(sidebar.x).toBe(key === 'leftSidebar' ? 0 : width - 188)
      for (const widget of result) {
        expect(widget.x + widget.width).toBeLessThanOrEqual(width)
        expect(widget.y + widget.height).toBeLessThanOrEqual(720)
      }
    }
  })
})

describe('anchored free placement', () => {
  const parent = (width: number) =>
    make('p', { x: 0, y: 0, width, height: 80 }, { layoutItem: { width: 'fixed' } }, null, 'PANEL')
  const kids = [
    make('l', { x: 10, y: 10, width: 50, height: 20 }, { layoutItem: { anchorX: 'left' } }, 'p'),
    make('r', { x: 340, y: 10, width: 50, height: 20 }, { layoutItem: { anchorX: 'right' } }, 'p'),
    make('c', { x: 175, y: 10, width: 50, height: 20 }, { layoutItem: { anchorX: 'center' } }, 'p'),
    make('s', { x: 10, y: 40, width: 380, height: 20 }, { layoutItem: { anchorX: 'stretch' } }, 'p'),
    make('n', { x: 340, y: 50, width: 50, height: 20 }, {}, 'p'),
  ]

  it('follows a parent resized by hand', () => {
    const previous = [parent(400), ...kids]
    const next = applyAutoLayout([parent(600), ...kids], SCREEN, previous)
    expect(rectOf(next, 'l')?.x).toBe(10)
    expect(rectOf(next, 'r')?.x).toBe(540)
    expect(rectOf(next, 'c')?.x).toBe(275)
    expect(rectOf(next, 's')).toMatchObject({ x: 10, width: 580 })
    expect(rectOf(next, 'n')?.x).toBe(340)
  })

  it('keeps a moved anchored widget where it was dropped', () => {
    const previous = [parent(400), ...kids]
    const moved = kids.map((kid) => (kid.id === 'r' ? { ...kid, x: 200 } : kid))
    const next = applyAutoLayout([parent(400), ...moved], SCREEN, previous)
    expect(rectOf(next, 'r')?.x).toBe(200)
  })

  it('keeps the right cluster of the header on the right edge when the screen widens', () => {
    const header = buildLayoutTemplate('appHeader', i18n.t, layoutTemplateSize('appHeader', SCREEN), 'light')
    const account = header.widgets.find((widget) => widget.name === 'Session')!
    expect(account.x + account.width).toBe(SCREEN.width - 20)
    expect(header.widgets.some((widget) => widget.config.autoLayout)).toBe(false)
    const widgets = header.widgets.map((widget) => normalizeWidget({ ...widget, screenId: 's' }))
    const wide = applyAutoLayout(widgets, { width: 1600, height: 900 })
    const moved = wide.find((widget) => widget.name === 'Session')!
    expect(moved.x + moved.width).toBe(1600 - 20)
    expect(wide.find((widget) => widget.name === 'Title')?.x).toBe(widgets.find((widget) => widget.name === 'Title')?.x)
  })
})

describe('factory equipment template', () => {
  it('gives every machine card a popup it opens', () => {
    const definition = buildLayoutTemplate('factoryEquipment', i18n.t, { width: 1680, height: 945 })
    const popups = definition.widgets.filter((widget) => widget.type === 'POPUP')
    expect(popups).toHaveLength(30)
    const targets = new Set(
      definition.widgets.flatMap((widget) => (widget.actions ?? []).map((action) => action.target)),
    )
    expect(popups.every((popup) => targets.has(popup.id))).toBe(true)
  })
})
