import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, ChevronRight, CircleDot, Folder, FolderOpen, RefreshCw } from 'lucide-react'
import { cn } from '@/utils/cn'
import type { OpcUaBrowseNode } from '../../types'
import { canBrowseNode, nodeDisplayName, ROOT_NODE_KEY, ROOT_OBJECTS_NODE } from '../../utils/opc-ua.utils'

export interface OpcUaTreeState {
  childrenByParent: Record<string, OpcUaBrowseNode[]>
  loadingNodeIds: ReadonlySet<string>
  error: string
  isExpanded: (nodeId: string) => boolean
  hasLoaded: (nodeId: string) => boolean
  toggleNode: (nodeId: string) => void
}

interface OpcUaTreeProps {
  tree: OpcUaTreeState
  objectsExpanded: boolean
  onToggleObjects: () => void
  selectedNodeId?: string
  /** IDs of OPC UA nodes that already have a project tag. */
  linkedNodeIds: ReadonlySet<string>
  onSelect: (node: OpcUaBrowseNode) => void
}

const rowClassName =
  'group flex h-8 items-center gap-1.5 rounded-md px-2 text-xs cursor-pointer select-none transition-colors'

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
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation()
        onToggle()
      }}
      aria-label={label}
      className="flex h-5 w-5 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground"
    >
      {loading ? (
        <RefreshCw size={12} className="animate-spin" />
      ) : expanded ? (
        <ChevronDown size={14} />
      ) : (
        <ChevronRight size={14} />
      )}
    </button>
  )
}

function FolderIcon({ open }: { open: boolean }) {
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center text-amber-500" aria-hidden="true">
      {open ? <FolderOpen size={15} /> : <Folder size={15} />}
    </span>
  )
}

/** Lazily expanded tree of the connection's address space, starting at the Objects folder. */
export function OpcUaTree({
  tree,
  objectsExpanded,
  onToggleObjects,
  selectedNodeId,
  linkedNodeIds,
  onSelect,
}: OpcUaTreeProps) {
  const { t } = useTranslation()
  const rootNodes = tree.childrenByParent[ROOT_NODE_KEY] ?? []
  const rootLoading = tree.loadingNodeIds.has(ROOT_NODE_KEY)
  const toggleLabel = (expanded: boolean, name: string) =>
    expanded ? t('ioBrowser.collapseNode', { name }) : t('ioBrowser.expandNode', { name })

  const renderNodes = (nodes: OpcUaBrowseNode[], depth: number): ReactNode =>
    nodes.map((node) => {
      const name = nodeDisplayName(node)
      const isSelected = selectedNodeId === node.nodeId

      if (!canBrowseNode(node)) {
        return (
          <div
            key={node.nodeId}
            role="treeitem"
            aria-level={depth + 1}
            aria-selected={isSelected}
            onClick={() => onSelect(node)}
            className={cn(rowClassName, 'hover:bg-muted/40', isSelected && 'bg-primary/10 text-primary font-semibold')}
            style={{ paddingLeft: `${8 + depth * 16 + 24}px` }}
          >
            <span className="flex h-5 w-5 shrink-0 items-center justify-center text-sky-500" aria-hidden="true">
              <CircleDot size={13} />
            </span>
            <span className="min-w-0 flex-1 truncate text-foreground font-medium" title={name}>
              {name}
            </span>
            {linkedNodeIds.has(node.nodeId) && (
              <span
                className="flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0 ml-auto pr-1"
                title={t('ioBrowser.linkedTagSuccess')}
              >
                <Check size={12} aria-hidden="true" />
                <span className="sr-only">{t('ioBrowser.linkedTagSuccess')}</span>
              </span>
            )}
          </div>
        )
      }

      const expanded = tree.isExpanded(node.nodeId)
      const loading = tree.loadingNodeIds.has(node.nodeId)
      const children = tree.childrenByParent[node.nodeId] ?? []
      return (
        <div key={node.nodeId}>
          <div
            role="treeitem"
            aria-level={depth + 1}
            aria-expanded={expanded}
            aria-selected={isSelected}
            onClick={() => onSelect(node)}
            className={cn(rowClassName, 'hover:bg-muted/50', isSelected && 'bg-primary/10 text-primary font-semibold')}
            style={{ paddingLeft: `${8 + depth * 16}px` }}
          >
            <ExpandButton
              expanded={expanded}
              loading={loading}
              label={toggleLabel(expanded, name)}
              onToggle={() => tree.toggleNode(node.nodeId)}
            />
            <FolderIcon open={expanded} />
            <span className="min-w-0 flex-1 truncate font-medium text-foreground">{name}</span>
          </div>
          {expanded && !loading && (
            <div role="group">
              {children.length > 0 ? (
                renderNodes(children, depth + 1)
              ) : tree.hasLoaded(node.nodeId) ? (
                <div
                  className="py-1 text-[11px] text-muted-foreground"
                  style={{ paddingLeft: `${8 + (depth + 1) * 16 + 24}px` }}
                >
                  {t('ioBrowser.emptyFolder')}
                </div>
              ) : null}
            </div>
          )}
        </div>
      )
    })

  const objectsName = t('ioBrowser.objectsRoot')
  return (
    <div role="tree" aria-label={t('ioBrowser.treeAria')} className="space-y-0.5">
      <div>
        <div
          role="treeitem"
          aria-level={1}
          aria-expanded={objectsExpanded}
          aria-selected={selectedNodeId === ROOT_OBJECTS_NODE.nodeId}
          onClick={() => onSelect(ROOT_OBJECTS_NODE)}
          className={cn(
            rowClassName,
            'hover:bg-muted/50',
            selectedNodeId === ROOT_OBJECTS_NODE.nodeId && 'bg-primary/10 text-primary font-semibold',
          )}
        >
          <ExpandButton
            expanded={objectsExpanded}
            loading={rootLoading && rootNodes.length === 0}
            label={toggleLabel(objectsExpanded, objectsName)}
            onToggle={onToggleObjects}
          />
          <FolderIcon open={objectsExpanded} />
          <span className="min-w-0 flex-1 truncate font-medium text-foreground">{objectsName}</span>
        </div>

        {objectsExpanded && (
          <div role="group">
            {rootLoading && rootNodes.length === 0 ? (
              <div className="py-2 text-[11px] text-muted-foreground flex items-center gap-2 pl-9" role="status">
                <RefreshCw size={12} className="animate-spin" aria-hidden="true" /> {t('ioBrowser.loadingList')}
              </div>
            ) : rootNodes.length === 0 ? (
              <div className="py-2 text-[11px] text-muted-foreground pl-9">
                {tree.error ? t('ioBrowser.loadListError') : t('ioBrowser.noChildNodes')}
              </div>
            ) : (
              renderNodes(rootNodes, 1)
            )}
          </div>
        )}
      </div>
    </div>
  )
}
