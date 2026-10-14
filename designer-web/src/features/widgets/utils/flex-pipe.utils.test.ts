import { describe, expect, it } from 'vitest'
import { PIPE_SHAPES } from '../constants/flex-pipe.constants'
import {
  buildPipeGeometry,
  pipeConditionUnavailable,
  pipeInsertDefaults,
  readPipeSettings,
  replacePipeShape,
} from './flex-pipe.utils'

const geometryOf = (config: Record<string, unknown>, width: number, height: number) =>
  buildPipeGeometry(readPipeSettings(config), width, height)

describe('flexible pipe geometry', () => {
  it('runs a straight pipe across the whole frame, whatever its size', () => {
    const geometry = geometryOf({ pipeShape: 'lr' }, 500, 40)
    expect(geometry.runs).toEqual([{ d: 'M 0 20 L 500 20', length: 500 }])
    expect(geometryOf({ pipeShape: 'lr' }, 120, 40).runs[0].length).toBe(120)
  })

  it('keeps the diameter when the frame is resized', () => {
    const settings = readPipeSettings({ pipeShape: 'lr', pipeDiameter: 30 })
    expect(buildPipeGeometry(settings, 100, 40).bore).toBe(buildPipeGeometry(settings, 900, 300).bore)
  })

  it('draws an elbow as one run with a circular bend, clamped to the frame', () => {
    const run = geometryOf({ pipeShape: 'lb', pipeBendRadius: 20 }, 200, 100).runs[0]
    expect(run.d).toBe('M 0 50 L 80 50 A 20 20 0 0 1 100 70 L 100 100')
    expect(run.length).toBeCloseTo(80 + Math.PI * 10 + 30)
    // A radius larger than the arms is limited to the shorter arm.
    expect(geometryOf({ pipeShape: 'lb', pipeBendRadius: 400 }, 200, 100).runs[0].d).toContain('A 50 50')
  })

  it('follows the inlet: the flow of an elbow can enter from either side', () => {
    const run = geometryOf({ pipeShape: 'lb', pipeInlet: 'bottom', pipeBendRadius: 0 }, 100, 100).runs[0]
    expect(run.d).toBe('M 50 100 L 50 50 L 0 50')
  })

  it('splits the flow of a tee and a cross at the center', () => {
    const tee = geometryOf({ pipeShape: 'lrb' }, 160, 96)
    expect(tee.runs.map((run) => run.d)).toEqual(['M 0 48 L 80 48', 'M 80 48 L 160 48', 'M 80 48 L 80 96'])
    expect(geometryOf({ pipeShape: 'lrtb', pipeInlet: 'top' }, 100, 100).runs).toHaveLength(4)
  })

  it('has a port in the middle of every connected side', () => {
    for (const shape of PIPE_SHAPES) {
      const { width, height } = shape.size
      const geometry = geometryOf({ pipeShape: shape.id }, width, height)
      expect(geometry.ports.map((port) => port.side)).toEqual(shape.sides)
    }
  })
})

describe('flexible pipe settings', () => {
  it('falls back to safe defaults for missing or invalid values', () => {
    const settings = readPipeSettings({ pipeShape: 'nope', pipeDiameter: 'x', flowAnimation: 'boom', pipeInlet: 'top' })
    expect(settings.shape.id).toBe('lr')
    expect(settings.diameter).toBe(24)
    expect(settings.animation).toBe('dash')
    expect(settings.inlet).toBe('left')
    expect(settings.flowing).toBe(true)
  })

  it('reads tag values for the flow (numbers, text states)', () => {
    expect(readPipeSettings({ flowing: 0 }).flowing).toBe(false)
    expect(readPipeSettings({ flowing: 'running', flowReverse: 1, flowSpeed: '120' })).toMatchObject({
      flowing: true,
      reverse: true,
      speed: 120,
    })
  })

  it('inserts and replaces shapes', () => {
    expect(pipeInsertDefaults('rb').config).toMatchObject({ iconSet: 'pipe', pipeShape: 'rb', flowMode: 'auto' })
    expect(replacePipeShape({ iconSet: 'pipe', pipeShape: 'lrb', pipeInlet: 'bottom' }, 'lr')).not.toHaveProperty(
      'pipeInlet',
    )
  })
})

describe('flexible pipe run mode', () => {
  const pipe = (config: Record<string, unknown>, bindings: { property: string; tagId: string }[] = []) => ({
    id: 'p',
    type: 'ICON',
    x: 0,
    y: 0,
    width: 100,
    height: 20,
    rotation: 0,
    zIndex: 0,
    config: { iconSet: 'pipe', ...config },
    bindings,
  })

  it('runs always in auto mode, never when off, and follows the condition otherwise', () => {
    expect(readPipeSettings({ flowMode: 'auto', flowing: false }).flowing).toBe(true)
    expect(readPipeSettings({ flowMode: 'off', flowing: true }).flowing).toBe(false)
    expect(readPipeSettings({ flowMode: 'condition', flowing: false }).flowing).toBe(false)
    expect(readPipeSettings({ flowMode: 'condition', flowing: true }).flowing).toBe(true)
  })

  it('reverses on a negative flow value', () => {
    expect(readPipeSettings({ flowValue: -3 }).reverse).toBe(true)
    expect(readPipeSettings({ flowValue: 3 }).reverse).toBe(false)
    expect(readPipeSettings({ flowValue: -3, flowReverse: true }).reverse).toBe(false)
  })

  it('stops a conditional flow at runtime without a usable result', () => {
    const snapshot = { run: { value: 1, quality: 'GOOD' } } as never
    expect(pipeConditionUnavailable(pipe({ flowMode: 'auto' }), snapshot)).toBe(false)
    expect(pipeConditionUnavailable(pipe({ flowMode: 'condition' }), snapshot)).toBe(true)
    const bound = pipe({ flowMode: 'condition' }, [{ property: 'flowing', tagId: 'run' }])
    expect(pipeConditionUnavailable(bound, {} as never, {})).toBe(true)
    expect(pipeConditionUnavailable(bound, snapshot, { flowing: true })).toBe(false)
    expect(pipeConditionUnavailable(bound, snapshot, {})).toBe(true)
  })
})
