import { describe, expect, it } from 'vitest'
import type { OpcUaBrowseNode } from '../types'
import { buildTreeRows, type OpcUaTreeData } from './opc-ua-tree.utils'
import { ROOT_NODE_KEY } from './opc-ua.utils'

const folder = (id: string): OpcUaBrowseNode => ({
  nodeId: id,
  browseName: id,
  displayName: id,
  nodeClass: 'Object',
  hasChildren: true,
})

const variable = (id: string): OpcUaBrowseNode => ({
  nodeId: id,
  browseName: id,
  displayName: id,
  nodeClass: 'Variable',
  dataType: 'Double',
  hasChildren: false,
})

function makeTree(overrides: Partial<OpcUaTreeData> = {}): OpcUaTreeData {
  return {
    childrenByParent: {},
    totalByParent: {},
    loadingNodeIds: new Set(),
    isExpanded: () => false,
    hasLoaded: () => true,
    hasMore: () => false,
    ...overrides,
  }
}

describe('buildTreeRows', () => {
  it('computes ancestor guides and isLast flags across nested folders', () => {
    const rows = buildTreeRows(
      makeTree({
        childrenByParent: {
          [ROOT_NODE_KEY]: [folder('ns=1;s=A'), folder('ns=1;s=B')],
          'ns=1;s=A': [variable('ns=1;s=A.Temp'), variable('ns=1;s=A.Press')],
          'ns=1;s=B': [variable('ns=1;s=B.Speed')],
        },
        isExpanded: (id) => id === 'ns=1;s=A' || id === 'ns=1;s=B',
      }),
      true,
    )

    expect(
      rows.map((row) =>
        row.kind === 'node' ? { id: row.node.nodeId, guides: row.guides, isLast: row.isLast } : row.kind,
      ),
    ).toEqual([
      'objects',
      { id: 'ns=1;s=A', guides: [], isLast: false },
      { id: 'ns=1;s=A.Temp', guides: [true], isLast: false },
      { id: 'ns=1;s=A.Press', guides: [true], isLast: true },
      { id: 'ns=1;s=B', guides: [], isLast: true },
      { id: 'ns=1;s=B.Speed', guides: [false], isLast: true },
    ])
  })

  it('keeps the vertical guide open until the trailing "more" row when a folder has more pages', () => {
    const rows = buildTreeRows(
      makeTree({
        childrenByParent: {
          [ROOT_NODE_KEY]: [folder('ns=1;s=Load')],
          'ns=1;s=Load': [variable('ns=1;s=Load.Tag1')],
        },
        isExpanded: (id) => id === 'ns=1;s=Load',
        hasMore: (id) => id === 'ns=1;s=Load',
      }),
      true,
    )

    expect(rows[2]).toMatchObject({ kind: 'node', isLast: false, guides: [false] })
    expect(rows[3]).toMatchObject({ kind: 'status', status: 'more', isLast: true, guides: [false] })
  })
})
