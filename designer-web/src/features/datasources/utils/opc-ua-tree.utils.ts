import type { OpcUaBrowseNode } from '../types'
import { canBrowseNode, ROOT_NODE_KEY } from './opc-ua.utils'

/** What the browser tree knows about the loaded part of the address space. */
export interface OpcUaTreeData {
  childrenByParent: Readonly<Record<string, OpcUaBrowseNode[]>>
  totalByParent: Readonly<Record<string, number>>
  loadingNodeIds: ReadonlySet<string>
  isExpanded: (nodeId: string) => boolean
  hasLoaded: (nodeId: string) => boolean
  hasMore: (nodeId: string) => boolean
}

/** One rendered row of the (virtualized) tree. `depth` 0 is the Objects folder. */
export type OpcUaTreeRow =
  | { kind: 'objects'; key: string }
  | {
      kind: 'node'
      key: string
      node: OpcUaBrowseNode
      depth: number
      folder: boolean
      /** 1-based position among the parent's children, and their total (aria-posinset/setsize). */
      position: number
      setSize: number
    }
  | {
      kind: 'status'
      key: string
      parentKey: string
      depth: number
      /** loading: first page; empty: no children; more: next page (loads when shown). */
      status: 'loading' | 'empty' | 'more'
    }

/** Flattens the expanded part of the tree into rows, in display order. */
export function buildTreeRows(tree: OpcUaTreeData, objectsExpanded: boolean): OpcUaTreeRow[] {
  const rows: OpcUaTreeRow[] = [{ kind: 'objects', key: 'objects' }]
  if (!objectsExpanded) return rows

  const visit = (parentKey: string, depth: number) => {
    const children = tree.childrenByParent[parentKey] ?? []
    if (children.length === 0) {
      if (parentKey === ROOT_NODE_KEY && tree.loadingNodeIds.has(parentKey))
        rows.push({ kind: 'status', key: `loading:${parentKey}`, parentKey, depth, status: 'loading' })
      else if (parentKey === ROOT_NODE_KEY || tree.hasLoaded(parentKey))
        rows.push({ kind: 'status', key: `empty:${parentKey}`, parentKey, depth, status: 'empty' })
      return
    }
    const setSize = tree.totalByParent[parentKey] ?? children.length
    children.forEach((node, index) => {
      const folder = canBrowseNode(node)
      rows.push({
        kind: 'node',
        key: `${parentKey}>${node.nodeId}`,
        node,
        depth,
        folder,
        position: index + 1,
        setSize,
      })
      if (folder && tree.isExpanded(node.nodeId) && !tree.loadingNodeIds.has(node.nodeId)) visit(node.nodeId, depth + 1)
    })
    if (tree.hasMore(parentKey))
      rows.push({ kind: 'status', key: `more:${parentKey}`, parentKey, depth, status: 'more' })
  }
  visit(ROOT_NODE_KEY, 1)
  return rows
}
