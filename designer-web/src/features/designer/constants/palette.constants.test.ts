import { RETIRED_EQUIPMENT_TYPES } from '@/features/widgets/utils/retired-equipment.utils'
import { describe, expect, it } from 'vitest'
import i18n from '@/i18n/config'
import { localizeWidgetDefaults } from '../utils/palette.utils'
import { DEFAULT_PALETTE, EXTENDED_PALETTE_ITEMS } from './palette.constants'

/**
 * Widget types with an active `widget_definitions` row; saving any other type
 * fails with 404. Sources: database/migrations 003 (core catalog), 007 (HTML),
 * 012 (advanced catalog), 016 (LANGUAGE_SELECTOR), 026
 * (RADIO), 029 (DATA_TABLE), 030 (charts), 032 (TRIANGLE), 045 (MODEL_3D), 052 (SCREEN_CONTAINER), 055 (HTTP_TABLE), 056 (NAV_MENU), 058 (VIDEO, REPEATER) and INPUT. Retired types
 * (equipment and basic widgets) are inactive and converted at read time.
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
  'SLIDER',
  'PROGRESS_BAR',
  'DATETIME',
  'NAVIGATION_BUTTON',
  'POPUP_BUTTON',
  'CHART',
  'REALTIME_TREND',
  'ALARM_LIST',
  'TAG_TABLE',
  // 007
  'HTML',
  // 012
  'SELECT',
  'CHECKBOX',
  'ROCKER_BUTTON',
  'ALARM_INFO',
  // 016
  'LANGUAGE_SELECTOR',
  // 026
  'RADIO',
  // 029
  'DATA_TABLE',
  // 030
  'AREA_CHART',
  'PIE_CHART',
  'DONUT_CHART',
  'SCATTER_CHART',
  // 032
  'TRIANGLE',
  // 045
  'MODEL_3D',
  // 052
  'SCREEN_CONTAINER',
  // 055
  'HTTP_TABLE',
  // 056
  'NAV_MENU',
  // 058
  'VIDEO',
  'REPEATER',
  // retired basic widgets: INPUT replaces TEXT_INPUT and NUMERIC_INPUT
  'INPUT',
])

const itemOf = (type: string) => DEFAULT_PALETTE.find((item) => item.type === type)

describe('DEFAULT_PALETTE', () => {
  it('keeps retired widget types out of the library', () => {
    for (const type of RETIRED_EQUIPMENT_TYPES) {
      expect(itemOf(type)).toBeUndefined()
    }
  })

  it('offers every additional widget exactly once in the library', () => {
    for (const item of EXTENDED_PALETTE_ITEMS) {
      expect(DEFAULT_PALETTE.filter((entry) => entry.type === item.type && entry.label === item.label)).toHaveLength(1)
    }
  })

  it('no longer offers the popup widget; popups are POPUP screens', () => {
    expect(DEFAULT_PALETTE.some((entry) => entry.type === 'POPUP')).toBe(false)
  })

  it('keeps merged widgets out of the palette (Button, Pie Chart and Line Chart replace them)', () => {
    for (const type of ['NAVIGATION_BUTTON', 'POPUP_BUTTON', 'DONUT_CHART', 'AREA_CHART']) {
      expect(itemOf(type), type).toBeUndefined()
    }
    expect(itemOf('PIE_CHART')?.defaultConfig?.innerRadius).toBe(0)
  })

  it('offers one text input that can switch to numeric entry', () => {
    const input = itemOf('INPUT')
    expect(input?.defaultSize).toEqual({ width: 220, height: 44 })
    expect(input?.defaultConfig).toEqual({ inputType: 'text', value: '', placeholder: 'Enter value' })
  })

  it('offers Text Area, Date Picker and Search Bar as presets of the INPUT widget', () => {
    const presets = DEFAULT_PALETTE.filter((entry) => entry.type === 'INPUT' && entry.paletteId)
    expect(presets.map((entry) => [entry.paletteId, entry.defaultConfig?.inputType])).toEqual([
      ['INPUT_MULTILINE', 'multiline'],
      ['INPUT_DATE', 'date'],
      ['INPUT_SEARCH', 'search'],
    ])
    expect(presets.every((entry) => entry.labelKey && entry.descriptionKey)).toBe(true)
  })

  it('draws the Bar Chart item as bars', () => {
    expect(itemOf('CHART')?.defaultConfig?.chartType).toBe('bar')
  })

  it('inserts switches, checkboxes and radios unchecked, with a label', () => {
    expect(itemOf('SWITCH')?.defaultConfig?.value).toBe(false)
    const checkbox = itemOf('CHECKBOX')
    expect(checkbox?.defaultConfig).toEqual({ label: 'Option', value: false })
    expect(checkbox?.defaultSize).toEqual({ width: 160, height: 40 })
    expect(localizeWidgetDefaults('CHECKBOX', checkbox?.defaultConfig, i18n.t)?.label).toBe('Tuỳ chọn')

    const radio = itemOf('RADIO')
    expect(radio?.defaultConfig).toEqual({ label: 'Option', value: false })
    expect(radio?.defaultSize).toEqual({ width: 160, height: 40 })
    expect(localizeWidgetDefaults('RADIO', radio?.defaultConfig, i18n.t)?.label).toBe('Tuỳ chọn')
  })

  it('groups square, circle, triangle and divider under Shapes', () => {
    const shapes = DEFAULT_PALETTE.filter((item) => item.category === 'Shapes').map((item) => item.type)
    expect(shapes).toEqual(['RECTANGLE', 'ELLIPSE', 'TRIANGLE', 'LINE'])
  })

  it('only contains types the server catalog can save', () => {
    for (const item of DEFAULT_PALETTE) expect(ACTIVE_DB_WIDGET_TYPES, item.type).toContain(item.type)
  })
})
