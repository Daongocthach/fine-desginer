import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import type { OpcUaBrowseNode } from '../../types'
import { formatShortDataType } from '../../utils/opc-ua-tree.utils'
import { canBrowseNode, nodeDisplayName } from '../../utils/opc-ua.utils'
import { OpcUaLinkedBadge, OpcUaNodeIcon } from './OpcUaNodeIcon'

interface OpcUaSearchResultsProps {
  nodes: readonly OpcUaBrowseNode[]
  isLoading: boolean
  truncated: boolean
  error: string
  selectedNodeId?: string
  linkedNodeIds: ReadonlySet<string>
  onSelect: (node: OpcUaBrowseNode) => void
  renderNodeAction?: (node: OpcUaBrowseNode) => ReactNode
  className?: string
}

/**
 * Flat list of OPC UA nodes matching a search query, with each node's parent
 * path so variables from nested folders can be distinguished at a glance.
 */
export function OpcUaSearchResults({
  nodes,
  isLoading,
  truncated,
  error,
  selectedNodeId,
  linkedNodeIds,
  onSelect,
  renderNodeAction,
  className,
}: OpcUaSearchResultsProps) {
  const { t } = useTranslation()

  if (isLoading) {
    return (
      <div className={cn('flex items-center gap-2 px-3 py-4 text-xs text-muted-foreground', className)} role="status">
        <Spinner className="size-3.5" />
        <span>{t('ioBrowser.searching')}</span>
      </div>
    )
  }

  return (
    <div className={cn('flex min-h-0 flex-1 flex-col', className)}>
      {truncated && (
        <Alert variant="warning" className="mx-3 mt-2 w-auto py-2">
          <AlertDescription>{t('ioBrowser.searchTruncatedWarning')}</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive" className="mx-3 mt-2 w-auto py-2">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!error && nodes.length === 0 ? (
        <div className="px-3 py-6 text-center text-xs text-muted-foreground">{t('ioBrowser.noSearchResults')}</div>
      ) : (
        <div
          className="min-h-0 flex-1 overflow-y-auto px-3 py-2"
          role="listbox"
          aria-label={t('ioBrowser.searchResultsAria')}
        >
          <div className="mb-1.5 px-2 text-2xs text-muted-foreground">
            {t('ioBrowser.searchResultCount', { count: nodes.length })}
          </div>
          <div className="flex flex-col gap-0.5">
            {nodes.map((node) => {
              const name = nodeDisplayName(node)
              const folder = canBrowseNode(node)
              const selected = selectedNodeId === node.nodeId
              const shortType = !folder ? formatShortDataType(node.dataType) : null
              const parentPath = node.path && node.path.length > 1 ? node.path.slice(0, -1).join(' / ') : ''
              const subtitle = parentPath ? `${parentPath} · ${node.nodeId}` : node.nodeId

              return (
                <div
                  key={node.nodeId}
                  role="option"
                  aria-selected={selected}
                  onClick={() => onSelect(node)}
                  className={cn(
                    'group flex cursor-pointer select-none items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors hover:bg-accent/70',
                    selected && 'bg-primary/10 hover:bg-primary/15',
                  )}
                >
                  <OpcUaNodeIcon kind={folder ? 'folder' : 'leaf'} node={node} selected={selected} />
                  <div className="min-w-0 flex-1">
                    <SimpleTooltip content={name}>
                      <div
                        className={cn(
                          'truncate',
                          selected ? 'font-semibold text-primary' : 'text-foreground',
                          folder && 'font-medium',
                        )}
                      >
                        {name}
                      </div>
                    </SimpleTooltip>
                    <div className="truncate text-2xs text-muted-foreground">{subtitle}</div>
                  </div>
                  <div className="ml-auto flex shrink-0 items-center gap-1.5">
                    {shortType && (
                      <span className="shrink-0 font-mono text-3xs text-muted-foreground/80">{shortType}</span>
                    )}
                    {renderNodeAction?.(node)}
                    {linkedNodeIds.has(node.nodeId) && <OpcUaLinkedBadge />}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
