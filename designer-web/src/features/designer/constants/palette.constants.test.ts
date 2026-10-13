import { RETIRED_EQUIPMENT_TYPES } from '@/features/widgets/utils/retired-equipment.utils'
import { describe, expect, it } from 'vitest'
import i18n from '@/i18n/config'
import { localizeWidgetDefaults } from '../utils/palette.utils'
import { DEFAULT_PALETTE, EXTENDED_PALETTE_ITEMS } from './palette.constants'

/**
 * Widget types with an active `widget_definitions` row; saving any other type
 * fails with 404. Sources: database/migrations 003 (core catalog), 007 (HTML),
 * 012 (advanced catalog), 016 (LANGUAGE_SELECTOR), 018 (POPUP), 026
 * (RADIO, CHECKBOX_GROUP), 029 (DATA_TABLE), 030 (charts) and 032 (TRIANGLE).
 */
const ACTIVE_DB_WIDGET_TYPES = new Set([
  // 003
  'TEXT',
  'NUMERIC_VALUE',
  'IMAGE',
  'ICON',
  'RECTANGLE',
  'ELLIPSE',
  'LINE',
  'PANEL',
  'GROUP',
  'BUTTON',
  'PUSH_BUTTON',
  'TOGGLE_BUTTON',
  'SWITCH',
  'NUMERIC_INPUT',
  'SLIDER',
  'LED',
  'INDICATOR',
  'PROGRESS_BAR',
  'GAUGE',
  'TANK',
  'DATETIME',
  'NAVIGATION_BUTTON',
  'POPUP_BUTTON',
  'CHART',
  'REALTIME_TREND',
  'ALARM_LIST',
  'TAG_TABLE',
  'MOTOR',
  'PUMP',
  'VALVE',
  'PIPE',
  'CONVEYOR',
  'FAN',
  'SENSOR',
  'HEATER',
  'CIRCUIT_BREAKER',
  // 007
  'HTML',
  // 012
  'IMAGE_CHANGER',
  'TEXT_INPUT',
  'SELECT',
  'RADIO_GROUP',
  'CHECKBOX',
  'ROCKER_BUTTON',
  'LINEAR_GAUGE',
  'DURATION_DISPLAY',
  'QUALITY_DISPLAY',
  'ALARM_INFO',
  // 016
  'LANGUAGE_SELECTOR',
  // 018
  'POPUP',
  // 026
  'RADIO',
  'CHECKBOX_GROUP',
  // 029
  'DATA_TABLE',
  // 030
  'AREA_CHART',
  'PIE_CHART',
  'DONUT_CHART',
  'SCATTER_CHART',
  // 032
  'TRIANGLE',
])

const itemOf = (type: string) => DEFAULT_PALETTE.find((item) => item.type === type)

describe('DEFAULT_PALETTE', () => {
  it('keeps retired industrial widgets out of the library', () => {
    for (const type of RETIRED_EQUIPMENT_TYPES) {
      expect(itemOf(type)).toBeUndefined()
    }
  })

  it('offers every additional widget exactly once in the library', () => {
    for (const item of EXTENDED_PALETTE_ITEMS) {
      expect(DEFAULT_PALETTE.filter((entry) => entry.type === item.type)).toHaveLength(1)
    }
  })

  it('offers the popup container in the default library', () => {
    expect(itemOf('POPUP')).toMatchObject({ category: 'Layout', defaultVisible: false })
  })

  it('offers a radio group instead of a single radio', () => {
    expect(DEFAULT_PALETTE.some((item) => item.type === 'RADIO')).toBe(false)
    const group = itemOf('RADIO_GROUP')
    expect(group?.defaultSize).toEqual({ width: 260, height: 48 })
    expect(group?.defaultConfig).toEqual({
      value: 'auto',
      options: [
        { label: 'Automatic', value: 'auto' },
        { label: 'Manual', value: 'manual' },
      ],
    })
  })

  it('draws the Bar Chart item as bars', () => {
    expect(itemOf('CHART')?.defaultConfig?.chartType).toBe('bar')
  })

  it('inserts switches and checkboxes unchecked, checkboxes with a label', () => {
    expect(itemOf('SWITCH')?.defaultConfig?.value).toBe(false)
    const checkbox = itemOf('CHECKBOX')
    expect(checkbox?.defaultConfig).toEqual({ label: 'Option', value: false })
    expect(checkbox?.defaultSize).toEqual({ width: 160, height: 40 })
    expect(localizeWidgetDefaults('CHECKBOX', checkbox?.defaultConfig, i18n.t)?.label).toBe('Tuỳ chọn')
  })

  it('groups square, circle, triangle and divider under Shapes', () => {
    const shapes = DEFAULT_PALETTE.filter((item) => item.category === 'Shapes').map((item) => item.type)
    expect(shapes).toEqual(['RECTANGLE', 'ELLIPSE', 'TRIANGLE', 'LINE'])
  })

  it('only contains types the server catalog can save', () => {
    for (const item of DEFAULT_PALETTE) expect(ACTIVE_DB_WIDGET_TYPES, item.type).toContain(item.type)
  })
})
