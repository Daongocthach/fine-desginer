import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { collectCopySet, duplicateWidgetInputs, pastePlacement, pasteWidgetInputs } from './widget-clipboard.utils'

function widget(id: string, overrides: Partial<DesignerWidget> = {}): DesignerWidget {
  return {
    id,
    type: 'TEXT',
    name: id,
    x: 0,
    y: 0,
    width: 50,
    height: 20,
    rotation: 0,
    zIndex: 0,
    config: {},
    ...overrides,
  }
}

const cards = [
  widget('cardA', { type: 'PANEL', x: 20, y: 20, width: 200, height: 150, zIndex: 1 }),
  widget('a1', { parentWidgetId: 'cardA', x: 30, y: 40, zIndex: 2 }),
  // Drawn on the card but never attached to it.
  widget('aLoose', { x: 30, y: 100, zIndex: 3 }),
  widget('cardB', { type: 'PANEL', x: 300, y: 20, width: 200, height: 150, zIndex: 4 }),
  widget('b1', { parentWidgetId: 'cardB', x: 310, y: 30, zIndex: 5 }),
  // Outside every card.
  widget('free', { x: 600, y: 20, zIndex: 6 }),
  // Inside card A's bounds but below it: not part of the card.
  widget('under', { x: 40, y: 60, zIndex: 0 }),
]

describe('collectCopySet', () => {
  it('takes the loose widgets drawn on a selected card and attaches them to it', () => {
    const copied = collectCopySet(cards, ['cardA'])
    expect(copied.map((item) => item.id)).toEqual(['cardA', 'a1', 'aLoose'])
    expect(copied.find((item) => item.id === 'aLoose')?.parentWidgetId).toBe('cardA')
  })

  it('keeps the document unchanged', () => {
    collectCopySet(cards, ['cardA'])
    expect(cards.find((item) => item.id === 'aLoose')?.parentWidgetId).toBeUndefined()
  })

  it('attaches a loose widget to the innermost card', () => {
    const nested = [
      widget('outer', { type: 'PANEL', x: 0, y: 0, width: 300, height: 300, zIndex: 1 }),
      widget('inner', { type: 'PANEL', parentWidgetId: 'outer', x: 10, y: 10, width: 100, height: 100, zIndex: 2 }),
      widget('label', { x: 20, y: 20, zIndex: 3 }),
    ]
    const copied = collectCopySet(nested, ['outer'])
    expect(copied.find((item) => item.id === 'label')?.parentWidgetId).toBe('inner')
  })
})

describe('duplicateWidgetInputs', () => {
  it('copies several cards with all their content and remaps every parent', () => {
    const copies = duplicateWidgetInputs(cards, ['cardA', 'cardB'], 10, 'screen')
    expect(copies).toHaveLength(5)
    const byName = new Map(copies.map((item) => [item.name, item]))
    const cardA = byName.get('cardA 1')!
    const cardB = byName.get('cardB 1')!
    expect(byName.get('a1')?.parentWidgetId).toBe(cardA.id)
    expect(byName.get('aLoose')?.parentWidgetId).toBe(cardA.id)
    expect(byName.get('b1')?.parentWidgetId).toBe(cardB.id)
    // Content moves with its card.
    expect(byName.get('aLoose')).toMatchObject({ x: 40, y: 110 })
    // Content stays above its card.
    expect(byName.get('aLoose')!.zIndex ?? 0).toBeGreaterThan(cardA.zIndex ?? 0)
  })

  it('makes a copied layout template root a plain widget', () => {
    const sidebar = widget('side', { type: 'PANEL', config: { layoutTemplateKey: 'leftSidebar', background: '#fff' } })
    const [copy] = duplicateWidgetInputs([sidebar], ['side'], 10, 'screen')
    expect(copy.config).toEqual({ background: '#fff' })
  })
})

describe('pasteWidgetInputs', () => {
  it('pastes back into the source card when asked to keep external parents', () => {
    const [copy] = pasteWidgetInputs([cards[1]], cards, 10, 'screen', { keepExternalParents: true })
    expect(copy.parentWidgetId).toBe('cardA')
  })

  it('pastes at the top level by default', () => {
    const [copy] = pasteWidgetInputs([cards[1]], cards, 10, 'screen')
    expect(copy.parentWidgetId).toBeNull()
  })
})

describe('pastePlacement', () => {
  const noSnap = (value: number) => value
  const screen = { width: 800, height: 600 }
  const copied = [widget('copy', { x: 100, y: 100, width: 50, height: 20 })]

  it('centres the copy on the point when no frame is under it', () => {
    const placement = pastePlacement(copied, [], { x: 400, y: 300 }, screen, noSnap)
    expect(placement).toEqual({ delta: { x: 375 - 100, y: 290 - 100 }, parentWidgetId: null })
  })

  it('puts the copy into the panel under the point, kept inside it', () => {
    const panel = widget('panel', { type: 'PANEL', x: 200, y: 200, width: 300, height: 200, zIndex: 1 })
    const placement = pastePlacement(copied, [panel], { x: 205, y: 205 }, screen, noSnap)
    expect(placement.parentWidgetId).toBe('panel')
    // Centred on the point would start left of the panel: clamped to its edge.
    expect(100 + placement.delta.x).toBe(200)
    expect(100 + placement.delta.y).toBe(200)
  })

  it('uses the topmost frame when frames overlap', () => {
    const back = widget('back', { type: 'GROUP', x: 0, y: 0, width: 800, height: 600, zIndex: 1 })
    const front = widget('front', { type: 'PANEL', x: 300, y: 250, width: 200, height: 150, zIndex: 5 })
    const placement = pastePlacement(copied, [front, back], { x: 400, y: 300 }, screen, noSnap)
    expect(placement.parentWidgetId).toBe('front')
  })

  it('ignores hidden frames and non-frame containers', () => {
    const hidden = widget('hidden', { type: 'PANEL', x: 0, y: 0, width: 800, height: 600, visible: false })
    const image = widget('image', { type: 'IMAGE', x: 0, y: 0, width: 800, height: 600, zIndex: 9 })
    const placement = pastePlacement(copied, [hidden, image], { x: 400, y: 300 }, screen, noSnap)
    expect(placement.parentWidgetId).toBeNull()
  })

  it('keeps a copy at the screen edge when the point is outside it', () => {
    const placement = pastePlacement(copied, [], { x: 0, y: 0 }, screen, noSnap)
    expect(100 + placement.delta.x).toBe(0)
    expect(100 + placement.delta.y).toBe(0)
  })

  it('moves the whole selection together and keeps children attached to their copied root', () => {
    const card = widget('card', { type: 'PANEL', x: 10, y: 10, width: 100, height: 100 })
    const child = widget('child', { parentWidgetId: 'card', x: 20, y: 20, width: 20, height: 20 })
    const panel = widget('panel', { type: 'PANEL', x: 400, y: 300, width: 300, height: 250, zIndex: 3 })
    const placement = pastePlacement([card, child], [panel], { x: 500, y: 400 }, screen, noSnap)
    const [pastedCard, pastedChild] = pasteWidgetInputs([card, child], [panel], 0, 'screen', { placement })
    expect(pastedCard.parentWidgetId).toBe('panel')
    expect(pastedChild.parentWidgetId).toBe(pastedCard.id)
    // The 100×100 card is centred on (500, 400) inside the panel; the child moves with it.
    expect(pastedCard).toMatchObject({ x: 450, y: 350 })
    expect(pastedChild).toMatchObject({ x: 460, y: 360 })
  })
})

describe('pasteWidgetInputs with a placement', () => {
  it('moves the copies by the placement and puts the roots into its parent', () => {
    const [copy] = pasteWidgetInputs([cards[1]], cards, 10, 'screen', {
      keepExternalParents: true,
      placement: { delta: { x: 50, y: -20 }, parentWidgetId: 'cardB' },
    })
    expect(copy.parentWidgetId).toBe('cardB')
    expect(copy.x).toBe(cards[1].x + 50)
    expect(copy.y).toBe(cards[1].y - 20)
  })
})
