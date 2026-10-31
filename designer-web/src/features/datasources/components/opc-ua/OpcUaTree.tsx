import { useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, ChevronRight } from 'lucide-react'
import { useVirtualRows } from '@/hooks'
import { cn } from '@/utils/cn'
import type { OpcUaBrowseNode, OpcUaNodeValue } from '../../types'
import { buildTreeRows, type OpcUaTreeData, type OpcUaTreeRow } from '../../utils/opc-ua-tree.utils'
import {
  formatNodeValue,
  isVariableNode,
  nodeDisplayName,
  ROOT_NODE_KEY,
  ROOT_OBJECTS_NODE,
} from '../../utils/opc-ua.utils'
import { Button } from '@/common/components/ui/button'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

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
  /** Current values of variables, shown next to their name. */
  values?: ReadonlyMap<string, OpcUaNodeValue>
  onSelect: (node: OpcUaBrowseNode) => void
  /** Readable variables in (and near) the viewport, for reading their values. */
  onVisibleVariablesChange?: (nodeIds: string[]) => void
  renderNodeAction?: (node: OpcUaBrowseNode) => ReactNode
  className?: string
}

/** Every row is h-8 (32 px) plus the 2 px gap below it. */
const ROW_HEIGHT = 34
const rowHeight = () => ROW_HEIGHT

const rowClassName =
  'group flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs cursor-pointer select-none transition-colors'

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
      className="h-5 w-5 rounded-md text-muted-foreground hover:bg-transparent hover:text-foreground"
    >
      {loading ? <Spinner className="size-3" /> : expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
    </Button>
  )
}

/** Value of a variable next to its name; the status code when the read was not good. */
function ValueBadge({ entry }: { entry?: OpcUaNodeValue }) {
  if (!entry) return null
  const good = entry.quality.startsWith('Good')
  return (
    <SimpleTooltip content={good ? formatNodeValue(entry.value, 2_000) : entry.quality}>
      <span
        className={cn(
          'ml-2 max-w-[45%] shrink-0 truncate font-mono text-2xs tabular-nums',
          good ? 'text-foreground/80' : 'text-warning',
        )}
      >
        {good ? formatNodeValue(entry.value, 40) : entry.quality}
      </span>
    </SimpleTooltip>
  )
}

const indent = (depth: number) => 8 + depth * 16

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
  values,
  onSelect,
  renderNodeAction,
  onVisibleVariablesChange,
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

  const visibleVariables = visibleRows
    .flatMap((row) =>
      row.kind === 'node' && isVariableNode(row.node) && row.node.readable !== false ? [row.node.nodeId] : [],
    )
    .join('\n')
  const reportVisible = useCallback(
    (ids: string) => onVisibleVariablesChange?.(ids ? ids.split('\n') : []),
    [onVisibleVariablesChange],
  )
  useEffect(() => reportVisible(visibleVariables), [reportVisible, visibleVariables])

  const renderRow = (row: OpcUaTreeRow) => {
    if (row.kind === 'objects') {
      const name = t('ioBrowser.objectsRoot')
      const selected = selectedNodeId === ROOT_OBJECTS_NODE.nodeId
      const rootLoading = loadingNodeIds.has(ROOT_NODE_KEY) && !(childrenByParent[ROOT_NODE_KEY]?.length ?? 0)
      return (
        <div
          role="treeitem"
          aria-level={1}
          aria-expanded={objectsExpanded}
          aria-selected={selected}
          onClick={() => onSelect(ROOT_OBJECTS_NODE)}
          className={cn(
            rowClassName,
            'hover:bg-muted/50',
            selected && 'bg-primary/10 font-semibold hover:bg-primary/15',
          )}
        >
          <ExpandButton
            expanded={objectsExpanded}
            loading={rootLoading}
            label={toggleLabel(objectsExpanded, name)}
            onToggle={onToggleObjects}
          />
          <span className={cn('min-w-0 flex-1 truncate font-medium', selected ? 'text-primary' : 'text-foreground')}>
            {name}
          </span>
        </div>
      )
    }

    if (row.kind === 'status') {
      const root = row.parentKey === ROOT_NODE_KEY
      const leaf = { paddingLeft: `${indent(row.depth) + 26}px` }
      if (row.status === 'loading')
        return (
          <div className="flex h-8 items-center gap-2 text-2xs text-muted-foreground" style={leaf} role="status">
            <Spinner className="size-3" /> {t('ioBrowser.loadingList')}
          </div>
        )
      if (row.status === 'more') {
        const loaded = childrenByParent[row.parentKey]?.length ?? 0
        return (
          <div className="flex h-8 items-center gap-2 text-2xs text-muted-foreground" style={leaf} role="status">
            <Spinner className="size-3" />
            {t('ioBrowser.loadingMore', {
              loaded: loaded.toLocaleString(),
              total: (totalByParent[row.parentKey] ?? loaded).toLocaleString(),
            })}
          </div>
        )
      }
      return (
        <div className="flex h-8 items-center text-2xs text-muted-foreground" style={leaf}>
          {root
            ? tree.error
              ? t('ioBrowser.loadListError')
              : t('ioBrowser.noChildNodes')
            : t('ioBrowser.emptyFolder')}
        </div>
      )
    }

    const { node, depth, folder, position, setSize } = row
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
      return (
        <div
          {...common}
          className={cn(
            rowClassName,
            'hover:bg-muted/40',
            selected && 'bg-primary/10 font-semibold hover:bg-primary/15',
          )}
          style={{ paddingLeft: `${indent(depth) + 26}px` }}
        >
          <SimpleTooltip content={name}>
            <span className={cn('min-w-0 flex-1 truncate', selected ? 'text-primary' : 'text-foreground')}>{name}</span>
          </SimpleTooltip>
          <ValueBadge entry={values?.get(node.nodeId)} />
          {renderNodeAction?.(node)}
          {linkedNodeIds.has(node.nodeId) && (
            <SimpleTooltip content={t('ioBrowser.linkedTagSuccess')}>
              <span className="flex items-center gap-1 text-2xs font-medium text-success shrink-0 ml-auto pr-1">
                <Check size={12} aria-hidden="true" />
                <span className="sr-only">{t('ioBrowser.linkedTagSuccess')}</span>
              </span>
            </SimpleTooltip>
          )}
        </div>
      )
    }

    const expanded = isExpanded(node.nodeId)
    const total = totalByParent[node.nodeId]
    return (
      <div
        {...common}
        aria-expanded={expanded}
        className={cn(rowClassName, 'hover:bg-muted/50', selected && 'bg-primary/10 font-semibold hover:bg-primary/15')}
        style={{ paddingLeft: `${indent(depth)}px` }}
      >
        <ExpandButton
          expanded={expanded}
          loading={loadingNodeIds.has(node.nodeId)}
          label={toggleLabel(expanded, name)}
          onToggle={() => tree.toggleNode(node.nodeId)}
        />
        <span className={cn('min-w-0 flex-1 truncate font-medium', selected ? 'text-primary' : 'text-foreground')}>
          {name}
        </span>
        {renderNodeAction?.(node)}
        {expanded && total !== undefined && (
          <span className="shrink-0 text-3xs text-muted-foreground tabular-nums">{total.toLocaleString()}</span>
        )}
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
          <div key={rows[index].key} className="absolute inset-x-0" style={{ top, height: ROW_HEIGHT - 2 }}>
            {renderRow(rows[index])}
          </div>
        ))}
      </div>
    </div>
  )
}
