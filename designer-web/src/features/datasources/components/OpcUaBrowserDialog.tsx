import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, RefreshCw, X } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/common/components/ui/dialog'
import { useProjectTags } from '@/features/tags/hooks'
import { getErrorMessage } from '@/services/api'
import { useOpcUaBrowser } from '../hooks/useOpcUaBrowser'
import { OPC_UA_NODE_VALUES_REFRESH_MS, useOpcUaNodeValues } from '../hooks/useOpcUaNodeValues'
import type { Datasource, OpcUaBrowseNode } from '../types'
import { isImportableVariable, isVariableNode, ROOT_NODE_KEY, ROOT_OBJECTS_NODE } from '../utils/opc-ua.utils'
import { CreateTagFromNodeForm } from './opc-ua/CreateTagFromNodeForm'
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
        aria-describedby={undefined}
        showCloseButton={false}
        className="flex h-[620px] max-h-[92vh] w-[980px] max-w-[96vw] flex-col gap-0 overflow-hidden rounded-xl p-0 focus:outline-none border-0 shadow-2xl"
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

  return (
    <>
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-border bg-slate-100 dark:bg-slate-850 px-4 text-foreground select-none">
        <DialogTitle className="text-sm font-semibold tracking-wide text-foreground">
          {t('ioBrowser.title')}
        </DialogTitle>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onClose}
          aria-label={t('ioBrowser.closeAria')}
          className="h-7 w-7 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X size={16} />
        </Button>
      </div>

      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-muted/30 px-4">
        <div className="flex items-center gap-3">
          <div className="flex flex-col">
            <span className="text-[10px] text-muted-foreground leading-none mb-1">{t('ioBrowser.ioHandler')}</span>
            <div
              title={datasource.name}
              className="flex h-7 w-72 items-center justify-between rounded-lg border border-input bg-field px-2.5 text-xs text-foreground"
            >
              <span className="font-medium truncate">{datasource.name}</span>
              <ChevronDown size={13} className="text-muted-foreground shrink-0 ml-1.5" aria-hidden="true" />
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            onClick={refresh}
            disabled={rootLoading}
            title={t('ioBrowser.refresh')}
            aria-label={t('ioBrowser.refresh')}
            className="mt-3.5 h-7 w-7"
          >
            <RefreshCw size={13} className={rootLoading ? 'animate-spin' : ''} />
          </Button>
        </div>
        <Badge variant="active" shape="pill" className="gap-1.5 font-medium lowercase">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-xs shadow-emerald-500/50" />
          {t('ioBrowser.connected')}
        </Badge>
      </div>

      <div className="flex min-h-0 flex-1 divide-x divide-border bg-background">
        <div className="min-h-0 w-[58%] flex flex-col">
          {browser.truncated && (
            <div
              role="alert"
              className="m-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-300"
            >
              {t('ioBrowser.truncatedWarning')}
            </div>
          )}
          {browser.error && (
            <div
              role="alert"
              className="m-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs text-destructive"
            >
              {browser.error}
            </div>
          )}
          <OpcUaTree
            className="flex-1 p-2"
            tree={browser}
            objectsExpanded={objectsExpanded}
            onToggleObjects={() => setObjectsExpanded((expanded) => !expanded)}
            selectedNodeId={selectedNode.nodeId}
            linkedNodeIds={linkedNodeIds}
            values={nodeValues.values}
            onSelect={setSelectedNode}
            onVisibleVariablesChange={setVisibleIds}
          />
          <div className="shrink-0 border-t border-border px-3 py-1.5 text-[11px] text-muted-foreground">
            {nodeValues.transport === 'push'
              ? t('ioBrowser.livePush')
              : t('ioBrowser.liveRefresh', { seconds: OPC_UA_NODE_VALUES_REFRESH_MS / 1000 })}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-4 bg-muted/15">
          <OpcUaNodeDetails
            node={selectedNode}
            showValue
            value={nodeValues.values.get(selectedNode.nodeId)}
            valueError={valueError}
          />
          {isImportableVariable(selectedNode) && canCreateTag && (
            <div className="pt-2">
              {linkedNodeIds.has(selectedNode.nodeId) ? (
                <div className="flex items-center gap-1.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  <Check size={14} aria-hidden="true" /> {t('ioBrowser.linkedTagSuccess')}
                </div>
              ) : (
                <CreateTagFromNodeForm
                  key={selectedNode.nodeId}
                  node={selectedNode}
                  projectId={projectId}
                  datasourceId={datasource.id}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
