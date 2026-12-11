import type { OpcUaBrowseNode } from '../types'
import { canBrowseNode, ROOT_NODE_KEY } from './opc-ua.utils'

/** Horizontal indent per tree level, in px. */
export const OPC_UA_LEVEL_INDENT = 20

/** x position (px) of the vertical guide line drawn under a parent at `depth - 1`. */
export const opcUaGuideX = (depth: number) => (depth - 1) * OPC_UA_LEVEL_INDENT + 14

/** Compact data-type label for tree/search rows (keeps title-case so it reads softly beside the name). */
export function formatShortDataType(dataType?: string | null): string | null {
  const raw = dataType?.trim()
  if (!raw) return null
  if (/^boolean$/i.test(raw)) return 'Bool'
  return raw.length > 12 ? `${raw.slice(0, 11)}…` : raw
}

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
      /** Ancestor levels (depth 1..depth-1) that still have siblings below this row. */
      guides: readonly boolean[]
      /** True when this row is the last sibling under its parent. */
      isLast: boolean
      /** 1-based position among the parent's children, and their total (aria-posinset/setsize). */
      position: number
      setSize: number
    }
  | {
      kind: 'status'
      key: string
      parentKey: string
      depth: number
      guides: readonly boolean[]
      isLast: boolean
      /** loading: first page; empty: no children; more: next page (loads when shown). */
      status: 'loading' | 'empty' | 'more'
    }

/** Flattens the expanded part of the tree into rows, in display order. */
export function buildTreeRows(tree: OpcUaTreeData, objectsExpanded: boolean): OpcUaTreeRow[] {
  const rows: OpcUaTreeRow[] = [{ kind: 'objects', key: 'objects' }]
  if (!objectsExpanded) return rows

  const visit = (parentKey: string, depth: number, ancestorGuides: readonly boolean[]) => {
    const children = tree.childrenByParent[parentKey] ?? []
    if (children.length === 0) {
      if (parentKey === ROOT_NODE_KEY && tree.loadingNodeIds.has(parentKey))
        rows.push({
          kind: 'status',
          key: `loading:${parentKey}`,
          parentKey,
          depth,
          guides: ancestorGuides,
          isLast: true,
          status: 'loading',
        })
      else if (parentKey === ROOT_NODE_KEY || tree.hasLoaded(parentKey))
        rows.push({
          kind: 'status',
          key: `empty:${parentKey}`,
          parentKey,
          depth,
          guides: ancestorGuides,
          isLast: true,
          status: 'empty',
        })
      return
    }
    const setSize = tree.totalByParent[parentKey] ?? children.length
    const hasMore = tree.hasMore(parentKey)
    children.forEach((node, index) => {
      const folder = canBrowseNode(node)
      const isLast = !hasMore && index === children.length - 1
      rows.push({
        kind: 'node',
        key: `${parentKey}>${node.nodeId}`,
        node,
        depth,
        folder,
        guides: ancestorGuides,
        isLast,
        position: index + 1,
        setSize,
      })
      if (folder && tree.isExpanded(node.nodeId) && !tree.loadingNodeIds.has(node.nodeId))
        visit(node.nodeId, depth + 1, [...ancestorGuides, !isLast])
    })
    if (hasMore)
      rows.push({
        kind: 'status',
        key: `more:${parentKey}`,
        parentKey,
        depth,
        guides: ancestorGuides,
        isLast: true,
        status: 'more',
      })
  }
  visit(ROOT_NODE_KEY, 1, [])
  return rows
}
