import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw, Search, X } from 'lucide-react'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogBar, DialogContent } from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useProjectTags } from '@/features/tags/hooks'
import { useDebouncedValue } from '@/hooks'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { useOpcUaBrowser } from '../hooks/useOpcUaBrowser'
import { useOpcUaNodeValues } from '../hooks/useOpcUaNodeValues'
import { useOpcUaSearch } from '../hooks/useOpcUaSearch'
import type { Datasource, OpcUaBrowseNode } from '../types'
import { isImportableVariable, isVariableNode, ROOT_NODE_KEY, ROOT_OBJECTS_NODE } from '../utils/opc-ua.utils'
import { CreateTagFromNodeButton } from './opc-ua/CreateTagFromNodeButton'
import { OpcUaNodeDetails } from './opc-ua/OpcUaNodeDetails'
import { OpcUaSearchResults } from './opc-ua/OpcUaSearchResults'
import { OpcUaTree } from './opc-ua/OpcUaTree'
import { WORKSPACE_DIALOG_SIZE } from '@/common/components/ui/dialog-sizes'

interface OpcUaBrowserDialogProps {
  datasource: Datasource | null
  projectId: string
  canCreateTag: boolean
  onClose: () => void
}

/**
 * Browses an OPC UA connection and shows the values it returns. With
 * `canCreateTag`, variables can also be turned into project tags.
 */
export function OpcUaBrowserDialog({ datasource, projectId, canCreateTag, onClose }: OpcUaBrowserDialogProps) {
  return (
    <Dialog open={datasource !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className={cn(WORKSPACE_DIALOG_SIZE, 'flex flex-col gap-0 overflow-hidden p-0')}
      >
        {datasource && (
          <OpcUaBrowser
            key={datasource.id}
            datasource={datasource}
            projectId={projectId}
            canCreateTag={canCreateTag}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function OpcUaBrowser({
  datasource,
  projectId,
  canCreateTag,
  onClose,
}: OpcUaBrowserDialogProps & { datasource: Datasource }) {
  const { t } = useTranslation()
  const browser = useOpcUaBrowser(projectId, datasource.id)
  const [searchText, setSearchText] = useState('')
  const debouncedSearch = useDebouncedValue(searchText.trim(), 300)
  const search = useOpcUaSearch(projectId, datasource.id, debouncedSearch, browser.fresherThan)
  const isSearching = debouncedSearch.length > 0
  const [selectedNode, setSelectedNode] = useState<OpcUaBrowseNode>(ROOT_OBJECTS_NODE)
  const [objectsExpanded, setObjectsExpanded] = useState(true)
  const tagsQuery = useProjectTags(projectId)
  const linkedNodeIds = useMemo(
    () =>
      new Set((tagsQuery.data ?? []).filter((tag) => tag.datasourceId === datasource.id).map((tag) => tag.externalId)),
    [datasource.id, tagsQuery.data],
  )
  const rootLoading = browser.loadingNodeIds.has(ROOT_NODE_KEY)

  // Values are read only for the selected variable, when its details are open.
  const showDetails = isVariableNode(selectedNode)
  const readIds = useMemo(
    () => (showDetails && selectedNode.readable !== false ? [selectedNode.nodeId] : []),
    [selectedNode, showDetails],
  )
  const nodeValues = useOpcUaNodeValues(projectId, datasource.id, readIds)
  const valueError = nodeValues.error ? getErrorMessage(nodeValues.error, t('ioBrowser.readError')) : undefined

  const refresh = () => {
    setSelectedNode(ROOT_OBJECTS_NODE)
    setObjectsExpanded(true)
    browser.refresh()
  }

  const endpoint = typeof datasource.config?.endpoint === 'string' ? datasource.config.endpoint : ''

  const renderNodeAction = (node: OpcUaBrowseNode) =>
    canCreateTag &&
    !tagsQuery.isPending &&
    !tagsQuery.isError &&
    isImportableVariable(node) &&
    !linkedNodeIds.has(node.nodeId) ? (
      <CreateTagFromNodeButton key={node.nodeId} node={node} projectId={projectId} datasourceId={datasource.id} />
    ) : null

  return (
    <>
      <DialogBar
        title={
          <SimpleTooltip content={endpoint || datasource.name}>
            <span className="block truncate">{datasource.name}</span>
          </SimpleTooltip>
        }
        onClose={onClose}
        actions={
          <SimpleTooltip content={t('ioBrowser.refresh')}>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={refresh}
              disabled={rootLoading}
              aria-label={t('ioBrowser.refresh')}
            >
              <RefreshCw className={cn('size-4', rootLoading && 'animate-spin')} aria-hidden="true" />
            </Button>
          </SimpleTooltip>
        }
      />

      <div className="flex min-h-0 flex-1 divide-x divide-border">
        <div className="flex min-h-0 w-[46%] min-w-[340px] flex-col">
          <div className="border-b border-border px-3 py-2.5">
            <div className="relative">
              <Input
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder={t('ioBrowser.searchPlaceholder')}
                aria-label={t('ioBrowser.searchPlaceholder')}
                startIcon={<Search className="size-3.5" />}
                className={cn('h-8 text-xs', searchText && 'pr-8')}
              />
              {searchText && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setSearchText('')}
                  aria-label={t('ioBrowser.clearSearch')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" />
                </Button>
              )}
            </div>
          </div>

          {isSearching ? (
            <OpcUaSearchResults
              nodes={search.nodes}
              isLoading={search.isLoading}
              truncated={search.truncated}
              error={search.error}
              selectedNodeId={selectedNode.nodeId}
              linkedNodeIds={linkedNodeIds}
              renderNodeAction={renderNodeAction}
              onSelect={setSelectedNode}
            />
          ) : (
            <>
              {browser.truncated && (
                <Alert variant="warning" className="mx-3 mt-3 w-auto py-2">
                  <AlertDescription>{t('ioBrowser.truncatedWarning')}</AlertDescription>
                </Alert>
              )}
              {browser.error && (
                <Alert variant="destructive" className="mx-3 mt-3 w-auto py-2">
                  <AlertDescription>{browser.error}</AlertDescription>
                </Alert>
              )}
              <OpcUaTree
                className="flex-1 px-3 py-2"
                tree={browser}
                objectsExpanded={objectsExpanded}
                onToggleObjects={() => setObjectsExpanded((expanded) => !expanded)}
                selectedNodeId={selectedNode.nodeId}
                linkedNodeIds={linkedNodeIds}
                renderNodeAction={renderNodeAction}
                onSelect={setSelectedNode}
              />
            </>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {showDetails && (
            <OpcUaNodeDetails
              node={selectedNode}
              value={nodeValues.values.get(selectedNode.nodeId)}
              valueError={valueError}
            />
          )}
        </div>
      </div>
    </>
  )
}
