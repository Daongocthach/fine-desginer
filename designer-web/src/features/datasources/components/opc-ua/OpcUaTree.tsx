import { useEffect, useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useVirtualRows } from '@/hooks'
import { cn } from '@/utils/cn'
import type { OpcUaBrowseNode } from '../../types'
import {
  buildTreeRows,
  formatShortDataType,
  OPC_UA_LEVEL_INDENT,
  type OpcUaTreeData,
  type OpcUaTreeRow,
} from '../../utils/opc-ua-tree.utils'
import { nodeDisplayName, ROOT_NODE_KEY, ROOT_OBJECTS_NODE } from '../../utils/opc-ua.utils'
import { Button } from '@/common/components/ui/button'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { OpcUaLinkedBadge, OpcUaNodeIcon, OpcUaTreeGuides } from './OpcUaNodeIcon'

export interface OpcUaTreeState extends OpcUaTreeData {
  loadingMoreIds: ReadonlySet<string>
  error: string
  toggleNode: (nodeId: string) => void
  loadMore: (parentKey: string) => void
}

interface OpcUaTreeProps {
  tree: OpcUaTreeState
  objectsExpanded: boolean
  onToggleObjects: () => void
  selectedNodeId?: string
  /** IDs of OPC UA nodes that already have a project tag. */
  linkedNodeIds: ReadonlySet<string>
  onSelect: (node: OpcUaBrowseNode) => void
  renderNodeAction?: (node: OpcUaBrowseNode) => ReactNode
  className?: string
}

/** Every row is h-8 (32 px) plus the 2 px gap below it. */
const ROW_HEIGHT = 34
const rowHeight = () => ROW_HEIGHT

const rowClassName =
  'group flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-lg pr-2 text-xs cursor-pointer select-none transition-colors'

function ExpandButton({
  expanded,
  loading,
  label,
  onToggle,
}: {
  expanded: boolean
  loading: boolean
  label: string
  onToggle: () => void
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      onClick={(event) => {
        event.stopPropagation()
        onToggle()
      }}
      aria-label={label}
      className="h-5 w-5 shrink-0 rounded-md text-muted-foreground hover:bg-transparent hover:text-foreground"
    >
      {loading ? <Spinner className="size-3" /> : expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
    </Button>
  )
}

/**
 * Lazily expanded tree of the connection's address space, starting at the
 * Objects folder. Rows are virtualized, so folders with tens of thousands of
 * children scroll smoothly; the next page of a folder loads when its last
 * loaded row scrolls into view.
 */
export function OpcUaTree({
  tree,
  objectsExpanded,
  onToggleObjects,
  selectedNodeId,
  linkedNodeIds,
  onSelect,
  renderNodeAction,
  className,
}: OpcUaTreeProps) {
  const { t } = useTranslation()
  const toggleLabel = (expanded: boolean, name: string) =>
    expanded ? t('ioBrowser.collapseNode', { name }) : t('ioBrowser.expandNode', { name })

  const { childrenByParent, totalByParent, loadingNodeIds, isExpanded, hasLoaded, hasMore, loadMore } = tree
  const rows = useMemo(
    () =>
      buildTreeRows(
        { childrenByParent, totalByParent, loadingNodeIds, isExpanded, hasLoaded, hasMore },
        objectsExpanded,
      ),
    [childrenByParent, totalByParent, loadingNodeIds, isExpanded, hasLoaded, hasMore, objectsExpanded],
  )
  const {
    scrollRef,
    onScroll,
    totalHeight,
    rows: windowRows,
  } = useVirtualRows({ count: rows.length, rowHeight, overscan: 10 })

  // Rendered "more" rows request the next page of their folder.
  const visibleRows = windowRows.map(({ index }) => rows[index])
  const pendingPages = visibleRows
    .filter((row): row is Extract<OpcUaTreeRow, { kind: 'status' }> => row.kind === 'status' && row.status === 'more')
    .map((row) => row.parentKey)
    .join('\n')
  useEffect(() => {
    if (pendingPages) for (const parentKey of pendingPages.split('\n')) loadMore(parentKey)
  }, [loadMore, pendingPages])

  const renderRow = (row: OpcUaTreeRow) => {
    if (row.kind === 'objects') {
      const name = t('ioBrowser.objectsRoot')
      const selected = selectedNodeId === ROOT_OBJECTS_NODE.nodeId
      const rootLoading = loadingNodeIds.has(ROOT_NODE_KEY) && !(childrenByParent[ROOT_NODE_KEY]?.length ?? 0)
      return (
        <div className="relative flex h-full items-center">
          <div
            role="treeitem"
            aria-level={1}
            aria-expanded={objectsExpanded}
            aria-selected={selected}
            onClick={() => onSelect(ROOT_OBJECTS_NODE)}
            onDoubleClick={onToggleObjects}
            className={cn(
              rowClassName,
              'pl-1 hover:bg-accent/70',
              selected && 'bg-primary/10 font-semibold hover:bg-primary/15',
            )}
          >
            <ExpandButton
              expanded={objectsExpanded}
              loading={rootLoading}
              label={toggleLabel(objectsExpanded, name)}
              onToggle={onToggleObjects}
            />
            <OpcUaNodeIcon kind="objects" selected={selected} />
            <span className={cn('min-w-0 flex-1 truncate font-medium', selected ? 'text-primary' : 'text-foreground')}>
              {name}
            </span>
          </div>
        </div>
      )
    }

    if (row.kind === 'status') {
      const root = row.parentKey === ROOT_NODE_KEY
      const statusStyle = { marginLeft: row.depth * OPC_UA_LEVEL_INDENT }
      const content =
        row.status === 'loading' ? (
          <div
            className="flex h-8 items-center gap-2 pl-2 text-2xs text-muted-foreground"
            style={statusStyle}
            role="status"
          >
            <Spinner className="size-3" /> {t('ioBrowser.loadingList')}
          </div>
        ) : row.status === 'more' ? (
          <div
            className="flex h-8 items-center gap-2 pl-2 text-2xs text-muted-foreground"
            style={statusStyle}
            role="status"
          >
            <Spinner className="size-3" />
            {t('ioBrowser.loadingMore', {
              loaded: (childrenByParent[row.parentKey]?.length ?? 0).toLocaleString(),
              total: (totalByParent[row.parentKey] ?? childrenByParent[row.parentKey]?.length ?? 0).toLocaleString(),
            })}
          </div>
        ) : (
          <div className="flex h-8 items-center pl-2 text-2xs text-muted-foreground" style={statusStyle}>
            {root
              ? tree.error
                ? t('ioBrowser.loadListError')
                : t('ioBrowser.noChildNodes')
              : t('ioBrowser.emptyFolder')}
          </div>
        )

      return (
        <div className="relative flex h-full items-center">
          <OpcUaTreeGuides depth={row.depth} guides={row.guides} isLast={row.isLast} />
          {content}
        </div>
      )
    }

    const { node, depth, folder, guides, isLast, position, setSize } = row
    const name = nodeDisplayName(node)
    const selected = selectedNodeId === node.nodeId
    const common = {
      role: 'treeitem',
      'aria-level': depth + 1,
      'aria-selected': selected,
      'aria-posinset': position,
      'aria-setsize': setSize,
      onClick: () => onSelect(node),
    } as const

    if (!folder) {
      const shortType = formatShortDataType(node.dataType)
      const linked = linkedNodeIds.has(node.nodeId)
      return (
        <div className="relative flex h-full items-center">
          <OpcUaTreeGuides depth={depth} guides={guides} isLast={isLast} />
          <div
            {...common}
            className={cn(
              rowClassName,
              'pl-2 hover:bg-accent/70',
              selected && 'bg-primary/10 font-medium hover:bg-primary/15',
            )}
            style={{ marginLeft: depth * OPC_UA_LEVEL_INDENT }}
          >
            <OpcUaNodeIcon kind="leaf" node={node} selected={selected} />
            <SimpleTooltip content={name}>
              <span className={cn('min-w-0 flex-1 truncate', selected ? 'text-primary' : 'text-foreground')}>
                {name}
              </span>
            </SimpleTooltip>
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              {shortType && <span className="shrink-0 font-mono text-3xs text-muted-foreground/80">{shortType}</span>}
              {renderNodeAction?.(node)}
              {linked && <OpcUaLinkedBadge />}
            </div>
          </div>
        </div>
      )
    }

    const expanded = isExpanded(node.nodeId)
    const total = totalByParent[node.nodeId]
    return (
      <div className="relative flex h-full items-center">
        <OpcUaTreeGuides depth={depth} guides={guides} isLast={isLast} />
        <div
          {...common}
          aria-expanded={expanded}
          onDoubleClick={() => tree.toggleNode(node.nodeId)}
          className={cn(
            rowClassName,
            'pl-1 hover:bg-accent/70',
            selected && 'bg-primary/10 font-semibold hover:bg-primary/15',
          )}
          style={{ marginLeft: depth * OPC_UA_LEVEL_INDENT }}
        >
          <ExpandButton
            expanded={expanded}
            loading={loadingNodeIds.has(node.nodeId)}
            label={toggleLabel(expanded, name)}
            onToggle={() => tree.toggleNode(node.nodeId)}
          />
          <OpcUaNodeIcon kind="folder" node={node} expanded={expanded} selected={selected} />
          <span className={cn('min-w-0 flex-1 truncate font-medium', selected ? 'text-primary' : 'text-foreground')}>
            {name}
          </span>
          {renderNodeAction?.(node)}
          {expanded && total !== undefined && (
            <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-3xs font-medium text-muted-foreground tabular-nums">
              {total.toLocaleString()}
            </span>
          )}
        </div>
      </div>
    )
  }

  return (
    <div
      ref={scrollRef}
      onScroll={onScroll}
      role="tree"
      aria-label={t('ioBrowser.treeAria')}
      className={cn('min-h-0 overflow-y-auto', className)}
    >
      {/* Only the rows in view are mounted; the spacer keeps the full scroll height. */}
      <div className="relative w-full" style={{ height: totalHeight }}>
        {windowRows.map(({ index, top }) => (
          <div key={rows[index].key} className="absolute inset-x-0" style={{ top, height: ROW_HEIGHT }}>
            {renderRow(rows[index])}
          </div>
        ))}
      </div>
    </div>
  )
}
