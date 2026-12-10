import { describe, expect, it } from 'vitest'
import type { Model3DPart } from '../types'
import {
  boundCountByPart,
  copiedStyle,
  isolationValues,
  matchParts,
  partDisplayName,
  pasteStyle,
} from './model-3d-editor.utils'
import { model3DSettings, withPartName } from './model-3d.utils'

const part = (key: string, name: string, children: Model3DPart[] = []): Model3DPart => ({
  key,
  name,
  isMesh: children.length === 0,
  children,
})

const TREE = [
  part('0', 'ROBOT', [part('0/0', 'R_01', [part('0/0/0', 'SCREW')]), part('0/1', 'R_02')]),
  part('1', 'TABLE'),
]

describe('model 3D editor utils', () => {
  it('isolates a part by hiding its siblings at every level up the tree', () => {
    expect(isolationValues(TREE, '0/0', { '1': { color: '#f00' } })).toEqual({
      '1': { color: '#f00', visible: false },
      '0/1': { visible: false },
    })
  })

  it('searches file and display names, flat with the assembly path', () => {
    const settings = { parts: {}, partNames: { '0/1': 'Gripper arm' } }
    const byName = matchParts(TREE, 'grip', 'all', settings, new Set())
    expect(byName.map((match) => match.part.key)).toEqual(['0/1'])
    expect(byName[0].path).toEqual(['ROBOT'])
    expect(matchParts(TREE, 'r_0', 'all', settings, new Set()).map((match) => match.part.key)).toEqual(['0/0', '0/1'])
  })

  it('filters parts with a joint, tags or hidden', () => {
    const settings = { parts: { '0/0': { pivot: [0, 0, 0] as [number, number, number] }, '1': { visible: false } }, partNames: {} }
    expect(matchParts(TREE, '', 'joints', settings, new Set()).map((match) => match.part.key)).toEqual(['0/0'])
    expect(matchParts(TREE, '', 'hidden', settings, new Set()).map((match) => match.part.key)).toEqual(['1'])
    expect(matchParts(TREE, '', 'bound', settings, new Set(['0/1'])).map((match) => match.part.key)).toEqual(['0/1'])
  })

  it('copies the look and motion of a part but not where its joint sits', () => {
    expect(copiedStyle({ color: '#f00', axis: 'x', pivot: [1, 2, 3], parent: '1', tooltip: 'Hi' })).toEqual({
      color: '#f00',
      axis: 'x',
    })
    expect(copiedStyle({ pivot: [1, 2, 3] })).toBeNull()
    expect(pasteStyle({ '0/1': { pivot: [1, 2, 3] } }, ['0/1', '1'], { color: '#0f0' })).toEqual({
      '0/1': { pivot: [1, 2, 3], color: '#0f0' },
      '1': { color: '#0f0' },
    })
  })

  it('counts the tags bound to each part', () => {
    const counts = boundCountByPart([
      { property: 'part_0_1_color', tagId: 't1' },
      { property: 'part_0_1_blink', tagId: 't2' },
      { property: 'part_1_visible' },
    ])
    expect(Object.fromEntries(counts)).toEqual({ '0/1': 2 })
  })

  it('keeps display names in the config, an empty one restores the file name', () => {
    const names = withPartName({}, '0/1', '  Gripper  ')
    expect(names).toEqual({ '0/1': 'Gripper' })
    expect(partDisplayName(TREE[0].children[1], names)).toBe('Gripper')
    expect(withPartName(names, '0/1', ' ')).toEqual({})
    expect(model3DSettings({ partNames: { '0/1': 'A', bad: 'B', '1': 3 } }).partNames).toEqual({ '0/1': 'A' })
  })
})
