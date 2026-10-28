import { describe, expect, it } from 'vitest'
import {
  boundPartKeys,
  defaultUpAxis,
  extractModelFiles,
  isCadFileName,
  isModelFileName,
  model3DSettings,
  modelConfigPatch,
  modelFormatOf,
  parsePartBindingProperty,
  partBindingProperty,
  partBoundValues,
  withoutPartBindings,
  withPartStyle,
} from './model-3d.utils'

describe('model file names', () => {
  it('accepts mesh and CAD formats, case-insensitively', () => {
    expect(['a.glb', 'b.STL', 'c.obj', 'd.stp', 'e.STEP', 'f.igs', 'g.iges', 'h.brep'].every(isModelFileName)).toBe(
      true,
    )
    expect(isModelFileName('a.fbx')).toBe(false)
    expect(isModelFileName('a.gltf')).toBe(false)
    expect(isCadFileName('pump.STP')).toBe(true)
    expect(isCadFileName('pump.glb')).toBe(false)
  })

  it('reads the stored format from the URL and picks the up axis', () => {
    expect(modelFormatOf('/uploads/projects/p/assets/x.stl')).toBe('stl')
    expect(modelFormatOf('/uploads/projects/p/assets/x.glb')).toBe('glb')
    expect(modelFormatOf('')).toBe('glb')
    expect(defaultUpAxis('stl')).toBe('Z')
    expect(defaultUpAxis('glb')).toBe('Y')
  })

  it('keeps only 3D files of a drop', () => {
    const files = [new File(['x'], 'pump.stp'), new File(['x'], 'photo.png'), new File(['x'], 'line.glb')]
    const transfer = { files } as unknown as DataTransfer
    expect(extractModelFiles(transfer).map((file) => file.name)).toEqual(['pump.stp', 'line.glb'])
    expect(extractModelFiles(null)).toEqual([])
  })
})

describe('model3DSettings', () => {
  it('keeps placement controls finite and supports X-up files', () => {
    const settings = model3DSettings({ upAxis: 'X', modelRotation: [90, 0, -45], gridOffset: [10, -5, 0] })
    expect(settings.upAxis).toBe('X')
    expect(settings.modelRotation).toEqual([90, 0, -45])
    expect(settings.gridOffset).toEqual([10, -5, 0])
    const invalid = model3DSettings({ modelRotation: [0, NaN, 0], gridOffset: [0, 1] })
    expect(invalid.modelRotation).toEqual([0, 0, 0])
    expect(invalid.gridOffset).toEqual([0, 0, 0])
  })
  it('defaults a new widget to grid, orbit and a transparent background', () => {
    expect(model3DSettings({})).toEqual({
      modelUrl: '',
      modelName: '',
      modelFormat: 'glb',
      upAxis: 'Y',
      modelRotation: [0, 0, 0],
      gridOffset: [0, 0, 0],
      showGrid: true,
      allowOrbit: true,
      autoRotate: false,
      wireframe: false,
      background: 'transparent',
      camera: undefined,
      parts: {},
    })
  })

  it('drops malformed cameras and part styles', () => {
    const settings = model3DSettings({
      modelUrl: '/uploads/a.stl',
      camera: { position: [1, 2], target: [0, 0, 0] },
      parts: { '0': { visible: false }, '1': { color: '' }, '2': 'red', '0/1': { color: '#ff0000' } },
    })
    expect(settings.modelFormat).toBe('stl')
    expect(settings.upAxis).toBe('Z')
    expect(settings.camera).toBeUndefined()
    expect(settings.parts).toEqual({ '0': { visible: false }, '0/1': { color: '#ff0000' } })
    expect(model3DSettings({ camera: { position: [1, 2, 3], target: [0, 0.5, 0] } }).camera).toEqual({
      position: [1, 2, 3],
      target: [0, 0.5, 0],
    })
  })
})

describe('config patches', () => {
  it('resets the camera and part styles of the previous model', () => {
    expect(modelConfigPatch({ url: '/uploads/projects/p/assets/x.stl', name: 'frame.stl' })).toEqual({
      modelUrl: '/uploads/projects/p/assets/x.stl',
      modelName: 'frame.stl',
      modelFormat: 'stl',
      upAxis: 'Z',
      modelRotation: [0, 0, 0],
      gridOffset: [0, 0, 0],
      camera: undefined,
      parts: undefined,
    })
  })

  it('merges a part style and removes it when back to default', () => {
    const hidden = withPartStyle({}, '0/2', { visible: false })
    expect(hidden).toEqual({ '0/2': { visible: false } })
    const coloured = withPartStyle(hidden, '0/2', { color: '#00ff00' })
    expect(coloured).toEqual({ '0/2': { visible: false, color: '#00ff00' } })
    expect(withPartStyle(coloured, '0/2', { visible: true, color: undefined })).toEqual({})
  })
})

describe('part bindings', () => {
  it('names part bindings as identifiers and parses them back', () => {
    expect(partBindingProperty('0/2/11', 'color')).toBe('part_0_2_11_color')
    expect(parsePartBindingProperty('part_0_2_11_color')).toEqual({ key: '0/2/11', property: 'color' })
    expect(parsePartBindingProperty('part_3_spin')).toEqual({ key: '3', property: 'spin' })
    expect(parsePartBindingProperty('part_0_rotation')).toBeUndefined()
    expect(parsePartBindingProperty('visible')).toBeUndefined()
    // The server limits binding names to 60 characters.
    expect(partBindingProperty(Array.from({ length: 30 }, () => '1').join('/'), 'visible')).toBeUndefined()
  })

  it('turns resolved binding values into part values', () => {
    expect(
      partBoundValues({
        part_0_color: '#16a34a',
        part_0_visible: 0,
        part_0_1_visible: 'true',
        part_0_1_angle: '45',
        part_2_spin: true,
        part_3_angle: 'abc',
        part_4_color: '',
        value: 1,
      }),
    ).toEqual({
      '0': { color: '#16a34a', visible: false },
      '0/1': { visible: true, angle: 45 },
      '2': { spin: 1 },
      '3': {},
      '4': {},
    })
    expect(partBoundValues(undefined)).toEqual({})
  })

  it('finds and removes the bindings of parts', () => {
    const bindings = [
      { property: 'part_0_1_color', tagId: 'a' },
      { property: 'part_2_spin', tagId: '' },
      { property: 'visible', tagId: 'b' },
    ]
    expect([...boundPartKeys(bindings)]).toEqual(['0/1'])
    expect(withoutPartBindings(bindings)).toEqual([{ property: 'visible', tagId: 'b' }])
  })

  it('keeps a non-default rotation axis in the part style', () => {
    expect(withPartStyle({}, '0', { axis: 'z' })).toEqual({ '0': { axis: 'z' } })
    expect(withPartStyle({ '0': { axis: 'z' } }, '0', { axis: 'y' })).toEqual({})
    expect(model3DSettings({ parts: { '0': { axis: 'x' }, '1': { axis: 'w' } } }).parts).toEqual({ '0': { axis: 'x' } })
  })
})
