import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw, X } from 'lucide-react'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useProjectTags } from '@/features/tags/hooks'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { useOpcUaBrowser } from '../hooks/useOpcUaBrowser'
import { OPC_UA_NODE_VALUES_REFRESH_MS, useOpcUaNodeValues } from '../hooks/useOpcUaNodeValues'
import type { Datasource, OpcUaBrowseNode } from '../types'
import { isImportableVariable, isVariableNode, ROOT_NODE_KEY, ROOT_OBJECTS_NODE } from '../utils/opc-ua.utils'
import { CreateTagFromNodeButton } from './opc-ua/CreateTagFromNodeButton'
import { OpcUaNodeDetails } from './opc-ua/OpcUaNodeDetails'
import { OpcUaTree } from './opc-ua/OpcUaTree'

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
        className="flex h-[680px] max-h-[92dvh] w-[1040px] max-w-[96vw] flex-col gap-0 overflow-hidden rounded-xl border border-border bg-background p-0 shadow-xl sm:max-w-[96vw]"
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
  const [selectedNode, setSelectedNode] = useState<OpcUaBrowseNode>(ROOT_OBJECTS_NODE)
  const [objectsExpanded, setObjectsExpanded] = useState(true)
  const tagsQuery = useProjectTags(projectId)
  const linkedNodeIds = useMemo(
    () =>
      new Set((tagsQuery.data ?? []).filter((tag) => tag.datasourceId === datasource.id).map((tag) => tag.externalId)),
    [datasource.id, tagsQuery.data],
  )
  const rootLoading = browser.loadingNodeIds.has(ROOT_NODE_KEY)

  // Values are read only for the variables on screen (reported by the virtualized
  // tree), plus the selected one.
  const [visibleIds, setVisibleIds] = useState<string[]>([])
  const readIds = useMemo(() => {
    const selectedId = isVariableNode(selectedNode) && selectedNode.readable !== false ? [selectedNode.nodeId] : []
    return [...new Set([...selectedId, ...visibleIds])]
  }, [selectedNode, visibleIds])
  const nodeValues = useOpcUaNodeValues(projectId, datasource.id, readIds)
  const valueError = nodeValues.error ? getErrorMessage(nodeValues.error, t('ioBrowser.readError')) : undefined

  const refresh = () => {
    setSelectedNode(ROOT_OBJECTS_NODE)
    setObjectsExpanded(true)
    browser.refresh()
  }

  const endpoint = typeof datasource.config?.endpoint === 'string' ? datasource.config.endpoint : ''

  return (
    <>
      <DialogDescription className="sr-only">{t('ioBrowser.title')}</DialogDescription>
      <header className="flex shrink-0 items-center gap-3 border-b border-border px-6 py-4">
        <div className="min-w-0 flex-1">
          <SimpleTooltip content={datasource.name}>
            <DialogTitle className="truncate text-base font-semibold text-foreground">{datasource.name}</DialogTitle>
          </SimpleTooltip>
          {endpoint && (
            <SimpleTooltip content={endpoint}>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{endpoint}</p>
            </SimpleTooltip>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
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
          <Button type="button" variant="ghost" size="icon-sm" onClick={onClose} aria-label={t('ioBrowser.closeAria')}>
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 divide-x divide-border">
        <div className="flex min-h-0 w-[54%] flex-col">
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
            values={nodeValues.values}
            renderNodeAction={(node) =>
              canCreateTag &&
              !tagsQuery.isPending &&
              !tagsQuery.isError &&
              isImportableVariable(node) &&
              !linkedNodeIds.has(node.nodeId) ? (
                <CreateTagFromNodeButton
                  key={node.nodeId}
                  node={node}
                  projectId={projectId}
                  datasourceId={datasource.id}
                />
              ) : null
            }
            onSelect={setSelectedNode}
            onVisibleVariablesChange={setVisibleIds}
          />
          <div className="flex shrink-0 items-center gap-1.5 border-t border-border/70 px-5 py-2.5 text-2xs text-muted-foreground">
            {!browser.error && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-success" />}
            {nodeValues.transport === 'push'
              ? t('ioBrowser.livePush')
              : t('ioBrowser.liveRefresh', { seconds: OPC_UA_NODE_VALUES_REFRESH_MS / 1000 })}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-background p-6">
          <OpcUaNodeDetails
            node={selectedNode}
            showValue
            value={nodeValues.values.get(selectedNode.nodeId)}
            valueError={valueError}
          />
        </div>
      </div>
    </>
  )
}
