import { describe, expect, it } from 'vitest'
import type { OpcUaBrowseNode } from '../types'
import { buildTreeRows, type OpcUaTreeData } from './opc-ua-tree.utils'
import { formatNodeValue, ROOT_NODE_KEY } from './opc-ua.utils'

const node = (nodeId: string, nodeClass: string, hasChildren = false): OpcUaBrowseNode => ({
  nodeId,
  browseName: nodeId,
  displayName: nodeId,
  nodeClass,
  hasChildren,
  readable: true,
})

describe('formatNodeValue', () => {
  it('formats the value types a connection returns', () => {
    expect(formatNodeValue(null)).toBe('—')
    expect(formatNodeValue(42)).toBe('42')
    expect(formatNodeValue(0.1 + 0.2)).toBe('0.3')
    expect(formatNodeValue(3.14159)).toBe('3.14')
    expect(formatNodeValue(true)).toBe('true')
    expect(formatNodeValue([1, 2])).toBe('[1,2]')
    expect(formatNodeValue('x'.repeat(100), 10)).toBe(`${'x'.repeat(9)}…`)
  })
})

describe('buildTreeRows', () => {
  const tree = (expanded: string[], overrides: Partial<OpcUaTreeData> = {}): OpcUaTreeData => {
    const childrenByParent = {
      [ROOT_NODE_KEY]: [node('A', 'Variable'), node('F', 'Object', true)],
      F: [node('B', 'Variable'), node('G', 'Object', true)],
      G: [] as OpcUaBrowseNode[],
    }
    return {
      childrenByParent,
      totalByParent: { [ROOT_NODE_KEY]: 2, F: 50_000, G: 0 },
      loadingNodeIds: new Set(),
      isExpanded: (id) => expanded.includes(id),
      hasLoaded: (id) => id in childrenByParent,
      hasMore: (id) => id === 'F',
      ...overrides,
    }
  }
  const describeRows = (data: OpcUaTreeData, objectsExpanded = true) =>
    buildTreeRows(data, objectsExpanded).map((row) =>
      row.kind === 'objects'
        ? 'objects'
        : row.kind === 'node'
          ? `${row.depth}:${row.node.nodeId}${row.position}/${row.setSize}`
          : `${row.depth}:${row.status}:${row.parentKey}`,
    )

  it('flattens expanded folders, with a "more" row for folders that have further pages', () => {
    expect(describeRows(tree([]))).toEqual(['objects', '1:A1/2', '1:F2/2'])
    expect(describeRows(tree(['F']))).toEqual(['objects', '1:A1/2', '1:F2/2', '2:B1/50000', '2:G2/50000', '2:more:F'])
    expect(describeRows(tree(['F', 'G']))).toEqual([
      'objects',
      '1:A1/2',
      '1:F2/2',
      '2:B1/50000',
      '2:G2/50000',
      '3:empty:G',
      '2:more:F',
    ])
    // G stays expanded but is hidden while F is collapsed.
    expect(describeRows(tree(['G']))).toEqual(['objects', '1:A1/2', '1:F2/2'])
    expect(describeRows(tree(['F']), false)).toEqual(['objects'])
  })

  it('shows loading for the root and hides a folder whose first page is loading', () => {
    expect(describeRows(tree([], { childrenByParent: {}, loadingNodeIds: new Set([ROOT_NODE_KEY]) }))).toEqual([
      'objects',
      '1:loading:__objects_root__',
    ])
    expect(describeRows(tree(['F'], { loadingNodeIds: new Set(['F']) }))).toEqual(['objects', '1:A1/2', '1:F2/2'])
  })
})
