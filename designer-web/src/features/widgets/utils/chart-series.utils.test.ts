import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '../types'
import { normalizeChartSeries, syncSeriesBindings } from './chart-series.utils'

describe('chart-series.utils', () => {
  it('normalizes legacy config.lines correctly', () => {
    const widget: DesignerWidget = {
      id: 'w1',
      type: 'REALTIME_TREND',
      x: 0,
      y: 0,
      width: 400,
      height: 200,
      rotation: 0,
      zIndex: 1,
      config: {
        lines: [
          { label: 'Flow In', color: '#111111' },
          { label: 'Flow Out', color: '#222222' },
        ],
      },
      bindings: [
        { property: 'value', tagId: 'tag_in' },
        { property: 'value2', tagId: 'tag_out' },
      ],
    }

    const series = normalizeChartSeries(widget)
    expect(series).toHaveLength(2)
    expect(series[0].name).toBe('Flow In')
    expect(series[0].color).toBe('#111111')
    expect(series[0].tagId).toBe('tag_in')
    expect(series[1].name).toBe('Flow Out')
    expect(series[1].color).toBe('#222222')
    expect(series[1].tagId).toBe('tag_out')
  })

  it('normalizes legacy single series correctly', () => {
    const widget: DesignerWidget = {
      id: 'w2',
      type: 'REALTIME_TREND',
      x: 0,
      y: 0,
      width: 400,
      height: 200,
      rotation: 0,
      zIndex: 1,
      config: {
        title: 'Temperature',
        color: '#ff0000',
      },
      bindings: [{ property: 'value', tagId: 'temp_tag' }],
    }

    const series = normalizeChartSeries(widget)
    expect(series).toHaveLength(1)
    expect(series[0].name).toBe('Temperature')
    expect(series[0].color).toBe('#ff0000')
    expect(series[0].tagId).toBe('temp_tag')
  })

  it('preserves existing series array without losing bindings or color', () => {
    const widget: DesignerWidget = {
      id: 'w3',
      type: 'REALTIME_TREND',
      x: 0,
      y: 0,
      width: 400,
      height: 200,
      rotation: 0,
      zIndex: 1,
      config: {
        series: [
          { id: 's1', name: 'Pressure 1', color: '#123456', tagId: 'p1' },
          { id: 's2', name: 'Pressure 2', color: '#654321', tagId: 'p2' },
          { id: 's3', name: 'Pressure 3', color: '#abcdef', tagId: 'p3' },
        ],
      },
      bindings: [
        { property: 's1', tagId: 'p1' },
        { property: 's2', tagId: 'p2' },
        { property: 's3', tagId: 'p3' },
      ],
    }

    const series = normalizeChartSeries(widget)
    expect(series).toHaveLength(3)
    expect(series[0].id).toBe('s1')
    expect(series[0].tagId).toBe('p1')
    expect(series[1].id).toBe('s2')
    expect(series[1].tagId).toBe('p2')
    expect(series[2].id).toBe('s3')
    expect(series[2].tagId).toBe('p3')
  })

  it('syncSeriesBindings produces consistent bindings for tags', () => {
    const seriesList = [
      { id: 's1', name: 'S1', color: '#111', tagId: 'tag1' },
      { id: 's2', name: 'S2', color: '#222', tagId: 'tag2' },
      { id: 's3', name: 'S3', color: '#333', tagId: 'tag3' },
    ]

    const bindings = syncSeriesBindings([], seriesList, 'widget_1')
    expect(bindings.some((b) => b.property === 's1' && b.tagId === 'tag1')).toBe(true)
    expect(bindings.some((b) => b.property === 'value' && b.tagId === 'tag1')).toBe(true)
    expect(bindings.some((b) => b.property === 's2' && b.tagId === 'tag2')).toBe(true)
    expect(bindings.some((b) => b.property === 's3' && b.tagId === 'tag3')).toBe(true)
  })
  it('removes bindings for deleted series while preserving unrelated bindings', () => {
    const oldSeries = [{ id: 'custom', name: 'Old', color: '#111', tagId: 'old-tag' }]
    const bindings = syncSeriesBindings(
      [
        { property: 'custom', tagId: 'old-tag' },
        { property: 'custom_x', tagId: 'x-tag' },
        { property: 'custom_y', tagId: 'y-tag' },
        { property: 'value', tagId: 'old-tag' },
        { property: 'visible', tagId: 'visibility-tag' },
      ],
      [],
      'widget',
      oldSeries,
    )
    expect(bindings).toEqual([{ property: 'visible', tagId: 'visibility-tag' }])
  })

  it('preserves an explicitly empty series list', () => {
    const widget: DesignerWidget = {
      id: 'empty',
      type: 'CHART',
      x: 0,
      y: 0,
      width: 400,
      height: 200,
      rotation: 0,
      zIndex: 0,
      config: { series: [] },
    }
    expect(normalizeChartSeries(widget)).toEqual([])
  })
})
