import type { ReactNode } from 'react'
import type { Screen, ScreenGroup } from '@/features/screens/types'
import type { ScreenGroupNode } from '../../utils/screen-layout.utils'
import type { useScreenDragDrop } from '../../hooks/useScreenDragDrop'
import { ScreenListSection, TreeElbow } from './ScreenListSection'

/** What the tree needs from the list tab: rendering of screens and actions, plus drag and drop. */
export interface ScreenTreeContext {
  dnd: ReturnType<typeof useScreenDragDrop>
  emptyGroupText: string
  renderScreen: (screen: Screen, bucket: string | null) => ReactNode
  renderGroupActions: (node: ScreenGroupNode) => ReactNode
  /** Effective parent of a group (null when top-level). */
  parentIdOf: (groupId: string) => string | null
  onToggleGroup: (group: ScreenGroup) => void
  collapseLabel: string
  expandLabel: string
}

export interface ScreenGroupTreeProps {
  node: ScreenGroupNode
  /** Nesting level: 0 for the top-level groups. */
  depth: number
  ctx: ScreenTreeContext
}

/** A group of the list, its child groups and its own screens (recursive). */
export function ScreenGroupTree({ node, depth, ctx }: ScreenGroupTreeProps) {
  const { group } = node
  const headerKey = `h:${group.id}`
  const beforeKey = `b:${group.id}`
  const hasContent = node.children.length > 0 || node.screens.length > 0

  return (
    <ScreenListSection
      title={group.name}
      count={node.totalScreens}
      depth={depth}
      collapsed={group.collapsed}
      onToggleCollapsed={() => ctx.onToggleGroup(group)}
      collapseLabel={ctx.collapseLabel}
      expandLabel={ctx.expandLabel}
      headerActions={ctx.renderGroupActions(node)}
      dragHandlers={ctx.dnd.dragProps(`g:${group.id}`)}
      dropHandlers={ctx.dnd.dropProps(headerKey, { groupId: group.id, beforeScreenId: null, parentGroupId: group.id })}
      dropActive={ctx.dnd.overKey === headerKey}
      beforeDropHandlers={ctx.dnd.dropProps(beforeKey, {
        groupId: null,
        beforeScreenId: null,
        parentGroupId: ctx.parentIdOf(group.id),
        beforeGroupId: group.id,
      })}
      beforeDropActive={ctx.dnd.overKey === beforeKey}
      empty={!hasContent}
      emptyText={ctx.emptyGroupText}
    >
      {node.children.map((child) => (
        <ScreenGroupTree key={child.group.id} node={child} depth={depth + 1} ctx={ctx} />
      ))}
      {node.screens.map((screen) => (
        <div key={screen.id} className="relative">
          <TreeElbow />
          {ctx.renderScreen(screen, group.id)}
        </div>
      ))}
    </ScreenListSection>
  )
}
