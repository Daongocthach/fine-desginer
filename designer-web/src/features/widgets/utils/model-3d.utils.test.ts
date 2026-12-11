import { describe, expect, it } from 'vitest'
import {
  jointParentOptions,
  pickedPartKey,
  roundPoint,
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
  activePartKeys,
  hasActivePartBelow,
  limitAngle,
  nearestPartIn,
  partAxisOf,
  siblingPartKeys,
  withDetectedJoints,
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
      runtimeHighQuality: false,
      background: 'transparent',
      camera: undefined,
      parts: {},
      partNames: {},
      labels: [],
      objects: [],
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

  it('stores a vector axis as a unit vector and keeps valid angle limits', () => {
    expect(withPartStyle({}, '0', { axis: [0, 3, 4] })).toEqual({ '0': { axis: [0, 0.6, 0.8] } })
    expect(withPartStyle({}, '0', { axis: [0, 0, 0] })).toEqual({})
    expect(withPartStyle({}, '0', { limits: [-90, 45] })).toEqual({ '0': { limits: [-90, 45] } })
    expect(withPartStyle({}, '0', { limits: [10, -10] })).toEqual({})
    expect(
      model3DSettings({ parts: { '0': { axis: [1, 0, 0], limits: [0, 90] }, '1': { axis: [1, 'a', 0] } } }).parts,
    ).toEqual({ '0': { axis: [1, 0, 0], limits: [0, 90] } })
    expect(partAxisOf({ axis: [1, 0, 0] })).toBe('custom')
    expect(limitAngle(120, [-45, 45])).toBe(45)
    expect(limitAngle(-120, undefined)).toBe(-120)
  })

  it('keeps opacity and blink settings within range, and reads blink and opacity tags', () => {
    expect(withPartStyle({}, '0', { opacity: 40, blinkColor: '#00ff00', blinkPeriodMs: 50 })).toEqual({
      '0': { opacity: 40, blinkColor: '#00ff00', blinkPeriodMs: 200 },
    })
    expect(withPartStyle({ '0': { opacity: 40 } }, '0', { opacity: 100, blinkPeriodMs: 1000 })).toEqual({})
    expect(model3DSettings({ parts: { '0': { opacity: -5 }, '1': { opacity: 'x' } } }).parts).toEqual({
      '0': { opacity: 0 },
    })
    expect(partBoundValues({ part_0_blink: 'false', part_0_opacity: '30', part_1_blink: 1 })).toEqual({
      '0': { blink: false, opacity: 30 },
      '1': { blink: true },
    })
  })

  it('finds the part or its nearest ancestor in a set, and keeps a tooltip', () => {
    const keys = new Set(['0', '0/1/2'])
    expect(nearestPartIn('0/1/2/3', (key) => keys.has(key))).toBe('0/1/2')
    expect(nearestPartIn('0/4', (key) => keys.has(key))).toBe('0')
    expect(nearestPartIn('1/0', (key) => keys.has(key))).toBeUndefined()
    expect(withPartStyle({}, '0', { tooltip: 'Pump P1' })).toEqual({ '0': { tooltip: 'Pump P1' } })
    expect(withPartStyle({ '0': { tooltip: 'x' } }, '0', { tooltip: '  ' })).toEqual({})
  })

  it('lists the parts the runtime addresses one by one', () => {
    const keys = activePartKeys(
      { parts: { '0/1': { color: '#f00', parent: '0/2' } }, labels: [{ id: 'l1', part: '1' }] },
      [{ property: 'part_0_3_spin', tagId: 't' }, { property: 'part_0_4_spin' }],
      [{ event: 'PART_CLICK', config: { partKey: '2/1' } }],
    )
    expect(keys).toEqual(['0/1', '0/2', '0/3', '1', '2/1'])
    expect(hasActivePartBelow(keys, '0')).toBe(true)
    expect(hasActivePartBelow(keys, '0/1')).toBe(false)
    expect(hasActivePartBelow(keys, '2')).toBe(true)
  })

  it('applies detected joints over the existing part styles', () => {
    const parts = withDetectedJoints(
      { '0/1': { color: '#f00' } },
      {
        bases: ['0/0'],
        joints: [{ part: '0/1', parent: '0/0', pivot: [0, 0, 1], axis: [0, 0, 2], radius: 0.1, score: 1 }],
        unlinked: [],
      },
    )
    expect(parts).toEqual({ '0/1': { color: '#f00', parent: '0/0', pivot: [0, 0, 1], axis: [0, 0, 1] } })
  })

  it('lists the parts beside a part', () => {
    const leaf = (key: string) => ({ key, name: key, isMesh: true, children: [] })
    const tree = [{ key: '0', name: 'Robot', isMesh: false, children: [leaf('0/0'), leaf('0/1')] }, leaf('1')]
    expect(siblingPartKeys(tree, '0/1')).toEqual(['0/0', '0/1'])
    expect(siblingPartKeys(tree, '1')).toEqual(['0', '1'])
  })

  it('reads travel bindings and keeps a positive motion time', () => {
    expect(parsePartBindingProperty('part_0_1_move')).toEqual({ key: '0/1', property: 'move' })
    expect(partBoundValues({ part_0_1_move: '25' })).toEqual({ '0/1': { move: 25 } })
    expect(withPartStyle({}, '0', { motionTime: 1.5 })).toEqual({ '0': { motionTime: 1.5 } })
    expect(withPartStyle({ '0': { motionTime: 2 } }, '0', { motionTime: 0 })).toEqual({})
    expect(withPartStyle({}, '0', { motionTime: 500 })).toEqual({ '0': { motionTime: 60 } })
    expect(model3DSettings({ parts: { '0': { motionTime: 0.5 }, '1': { motionTime: -1 } } }).parts).toEqual({
      '0': { motionTime: 0.5 },
    })
  })

  it('keeps a joint origin and a parent joint that does not loop', () => {
    expect(withPartStyle({}, '1', { pivot: [0.1, 0, 2], parent: '0/2' })).toEqual({
      '1': { pivot: [0.1, 0, 2], parent: '0/2' },
    })
    // A part cannot hang from itself or from a part inside it.
    expect(withPartStyle({}, '1', { parent: '1/0' })).toEqual({})
    expect(
      model3DSettings({ parts: { '0': { pivot: [1, 2] }, '1': { parent: '1' }, '2': { parent: '0' } } }).parts,
    ).toEqual({
      '2': { parent: '0' },
    })
  })

  it('lists joint parents without the part, its children and parts hanging below it', () => {
    const leaf = (key: string) => ({ key, name: key, isMesh: true, children: [] })
    const tree = [
      { key: '0', name: 'base', isMesh: false, children: [leaf('0/0')] },
      { key: '1', name: 'arm', isMesh: false, children: [leaf('1/0')] },
      leaf('2'),
    ]
    // "2" is jointed to the arm, so the arm cannot be jointed to "2".
    const options = jointParentOptions(tree, '1', { '2': { parent: '1/0' } }).map((part) => part.key)
    expect(options).toEqual(['0', '0/0'])
  })

  it('climbs to the assembly when the selected part is clicked again', () => {
    expect(pickedPartKey('0/1/2', null)).toBe('0/1/2')
    expect(pickedPartKey('0/1/2', '0/1/2')).toBe('0/1')
    expect(pickedPartKey('0/1/2', '0/1')).toBe('0')
    // From the top assembly a click starts again at the clicked part.
    expect(pickedPartKey('0/1/2', '0')).toBe('0/1/2')
    expect(pickedPartKey('3', '0/1')).toBe('3')
    expect(roundPoint([0.123456789, -0, 1e-9])).toEqual([0.123457, 0, 1e-9])
  })
})
