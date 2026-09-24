import { useState } from 'react'
import { Box, ChevronDown, ChevronRight, Code2, RefreshCw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

export interface OpcUaBrowserNodeItem {
  id: string
  name: string
  displayName: string
  nodeType: 'folder' | 'object' | 'method' | 'variable'
  typeLabel: string
  browseName: {
    node: string
    namespace: string
  }
  dataType?: {
    type: string
    extendedType?: string
  }
  identifier: {
    node: string
    namespace: string
  }
  children?: OpcUaBrowserNodeItem[]
}

const DEFAULT_BROWSER_TREE: OpcUaBrowserNodeItem[] = [
  {
    id: 'objects',
    name: 'Objects',
    displayName: 'Objects',
    nodeType: 'folder',
    typeLabel: 'FolderType',
    browseName: { node: 'Objects', namespace: '0' },
    dataType: { type: '<None>', extendedType: '<None>' },
    identifier: { node: 'i=85', namespace: '0' },
    children: [
      {
        id: 'aliases',
        name: 'Aliases',
        displayName: 'Aliases',
        nodeType: 'folder',
        typeLabel: 'FolderType',
        browseName: { node: 'Aliases', namespace: '1' },
        dataType: { type: '<None>', extendedType: '<None>' },
        identifier: { node: 'ns=1;s=Aliases', namespace: '1' },
        children: [
          {
            id: 'find-alias-1',
            name: 'FindAlias',
            displayName: 'FindAlias',
            nodeType: 'method',
            typeLabel: 'MethodType',
            browseName: { node: 'FindAlias', namespace: '1' },
            dataType: { type: '<None>', extendedType: '<None>' },
            identifier: { node: 'ns=1;s=Aliases.FindAlias', namespace: '1' },
          },
          {
            id: 'tag-variables',
            name: 'TagVariables',
            displayName: 'TagVariables',
            nodeType: 'folder',
            typeLabel: 'FolderType',
            browseName: { node: 'TagVariables', namespace: '1' },
            dataType: { type: '<None>', extendedType: '<None>' },
            identifier: { node: 'ns=1;s=Aliases.TagVariables', namespace: '1' },
          },
          {
            id: 'topics',
            name: 'Topics',
            displayName: 'Topics',
            nodeType: 'folder',
            typeLabel: 'FolderType',
            browseName: { node: 'Topics', namespace: '1' },
            dataType: { type: '<None>', extendedType: '<None>' },
            identifier: { node: 'ns=1;s=Aliases.Topics', namespace: '1' },
            children: [
              {
                id: 'find-alias-2',
                name: 'FindAlias',
                displayName: 'FindAlias',
                nodeType: 'method',
                typeLabel: 'MethodType',
                browseName: { node: 'FindAlias', namespace: '1' },
                dataType: { type: '<None>', extendedType: '<None>' },
                identifier: { node: 'ns=1;s=Aliases.Topics.FindAlias', namespace: '1' },
                children: [
                  {
                    id: 'input-arguments',
                    name: 'InputArguments',
                    displayName: 'InputArguments',
                    nodeType: 'variable',
                    typeLabel: 'PropertyType',
                    browseName: { node: 'InputArguments', namespace: '0' },
                    dataType: { type: 'Argument', extendedType: 'Array of Argument' },
                    identifier: { node: 'ns=1;s=Aliases.Topics.FindAlias.InputArguments', namespace: '1' },
                  },
                  {
                    id: 'output-arguments',
                    name: 'OutputArguments',
                    displayName: 'OutputArguments',
                    nodeType: 'variable',
                    typeLabel: 'PropertyType',
                    browseName: { node: 'OutputArguments', namespace: '0' },
                    dataType: { type: 'Argument', extendedType: 'Array of Argument' },
                    identifier: { node: 'ns=1;s=Aliases.Topics.FindAlias.OutputArguments', namespace: '1' },
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'datalayer',
    name: 'Datalayer',
    displayName: 'Datalayer',
    nodeType: 'folder',
    typeLabel: 'FolderType',
    browseName: { node: 'Datalayer', namespace: '2' },
    dataType: { type: '<None>', extendedType: '<None>' },
    identifier: { node: 'ns=2;s=Datalayer', namespace: '2' },
    children: [
      {
        id: 'datalayer-child',
        name: 'datalayer',
        displayName: 'datalayer',
        nodeType: 'folder',
        typeLabel: 'FolderType',
        browseName: { node: 'datalayer', namespace: '2' },
        dataType: { type: '<None>', extendedType: '<None>' },
        identifier: { node: 'ns=2;s=Datalayer.datalayer', namespace: '2' },
      },
      {
        id: 'devices',
        name: 'devices',
        displayName: 'devices',
        nodeType: 'folder',
        typeLabel: 'FolderType',
        browseName: { node: 'devices', namespace: '2' },
        dataType: { type: '<None>', extendedType: '<None>' },
        identifier: { node: 'ns=2;s=Datalayer.devices', namespace: '2' },
        children: [
          {
            id: 'remotes',
            name: 'remotes',
            displayName: 'remotes',
            nodeType: 'folder',
            typeLabel: 'FolderType',
            browseName: { node: 'remotes', namespace: '2' },
            dataType: { type: '<None>', extendedType: '<None>' },
            identifier: { node: 'ns=2;s=Datalayer.devices.remotes', namespace: '2' },
            children: [
              {
                id: 'create-method',
                name: 'create',
                displayName: 'create',
                nodeType: 'method',
                typeLabel: 'MethodType',
                browseName: { node: 'create', namespace: '2' },
                dataType: { type: '<None>', extendedType: '<None>' },
                identifier: { node: 'ns=2;s=Datalayer.devices.remotes.create', namespace: '2' },
              },
              {
                id: 'remotes-var',
                name: 'remotes',
                displayName: 'remotes',
                nodeType: 'variable',
                typeLabel: 'BaseVariableType',
                browseName: { node: 'remotes', namespace: '2' },
                dataType: { type: 'String', extendedType: '<None>' },
                identifier: { node: 'ns=2;s=Datalayer.devices.remotes.remotes', namespace: '2' },
              },
            ],
          },
          {
            id: 'diagnosis',
            name: 'diagnosis',
            displayName: 'diagnosis',
            nodeType: 'folder',
            typeLabel: 'FolderType',
            browseName: { node: 'diagnosis', namespace: '2' },
            dataType: { type: '<None>', extendedType: '<None>' },
            identifier: { node: 'ns=2;s=Datalayer.devices.diagnosis', namespace: '2' },
          },
          {
            id: 'fieldbuses',
            name: 'fieldbuses',
            displayName: 'fieldbuses',
            nodeType: 'folder',
            typeLabel: 'FolderType',
            browseName: { node: 'fieldbuses', namespace: '2' },
            dataType: { type: '<None>', extendedType: '<None>' },
            identifier: { node: 'ns=2;s=Datalayer.devices.fieldbuses', namespace: '2' },
            children: [
              {
                id: 'ethercat',
                name: 'ethercat',
                displayName: 'ethercat',
                nodeType: 'folder',
                typeLabel: 'FolderType',
                browseName: { node: 'ethercat', namespace: '2' },
                dataType: { type: '<None>', extendedType: '<None>' },
                identifier: { node: 'ns=2;s=Datalayer.devices.fieldbuses.ethercat', namespace: '2' },
              },
            ],
          },
          {
            id: 'framework',
            name: 'framework',
            displayName: 'framework',
            nodeType: 'folder',
            typeLabel: 'FolderType',
            browseName: { node: 'framework', namespace: '2' },
            dataType: { type: '<None>', extendedType: '<None>' },
            identifier: { node: 'ns=2;s=Datalayer.devices.framework', namespace: '2' },
          },
          {
            id: 'opcuaserver',
            name: 'opcuaserver',
            displayName: 'opcuaserver',
            nodeType: 'folder',
            typeLabel: 'FolderType',
            browseName: { node: 'opcuaserver', namespace: '2' },
            dataType: { type: '<None>', extendedType: '<None>' },
            identifier: { node: 'ns=2;s=Datalayer.devices.opcuaserver', namespace: '2' },
          },
          {
            id: 'plc',
            name: 'plc',
            displayName: 'plc',
            nodeType: 'folder',
            typeLabel: 'FolderType',
            browseName: { node: 'plc', namespace: '2' },
            dataType: { type: '<None>', extendedType: '<None>' },
            identifier: { node: 'ns=2;s=Datalayer.devices.plc', namespace: '2' },
          },
        ],
      },
    ],
  },
  {
    id: 'server',
    name: 'Server',
    displayName: 'Server',
    nodeType: 'folder',
    typeLabel: 'ServerType',
    browseName: { node: 'Server', namespace: '0' },
    dataType: { type: '<None>', extendedType: '<None>' },
    identifier: { node: 'i=2253', namespace: '0' },
    children: [
      {
        id: 'server-capabilities',
        name: 'ServerCapabilities',
        displayName: 'ServerCapabilities',
        nodeType: 'folder',
        typeLabel: 'ServerCapabilitiesType',
        browseName: { node: 'ServerCapabilities', namespace: '0' },
        dataType: { type: '<None>', extendedType: '<None>' },
        identifier: { node: 'i=2268', namespace: '0' },
      },
      {
        id: 'server-diagnostics',
        name: 'ServerDiagnostics',
        displayName: 'ServerDiagnostics',
        nodeType: 'folder',
        typeLabel: 'ServerDiagnosticsType',
        browseName: { node: 'ServerDiagnostics', namespace: '0' },
        dataType: { type: '<None>', extendedType: '<None>' },
        identifier: { node: 'i=2274', namespace: '0' },
      },
      {
        id: 'server-status',
        name: 'ServerStatus',
        displayName: 'ServerStatus',
        nodeType: 'variable',
        typeLabel: 'ServerStatusType',
        browseName: { node: 'ServerStatus', namespace: '0' },
        dataType: { type: 'ServerStatusDataType', extendedType: '<None>' },
        identifier: { node: 'i=2256', namespace: '0' },
      },
    ],
  },
]

export interface OpcUaBrowserModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  connectionName?: string
  endpoint?: string
}

export default function OpcUaBrowserModal({
  open,
  onOpenChange,
  connectionName = 'x8 (opcua.shmi)',
  endpoint = 'opc.tcp://localhost:4840/FINE/Simulator',
}: OpcUaBrowserModalProps) {
  const [collapsedNodes, setCollapsedNodes] = useState<Record<string, boolean>>({
    objects: false,
    aliases: false,
    topics: false,
    datalayer: false,
    devices: false,
    remotes: false,
    fieldbuses: false,
    server: true,
  })

  const [selectedNode, setSelectedNode] = useState<OpcUaBrowserNodeItem>(DEFAULT_BROWSER_TREE[0])
  const [refreshing, setRefreshing] = useState(false)

  const toggleNode = (nodeId: string) => {
    setCollapsedNodes((prev) => ({
      ...prev,
      [nodeId]: !prev[nodeId],
    }))
  }

  const handleRefresh = () => {
    setRefreshing(true)
    setTimeout(() => {
      setRefreshing(false)
    }, 400)
  }

  const renderTreeItem = (node: OpcUaBrowserNodeItem, depth = 0) => {
    const hasChildren = Boolean(node.children && node.children.length > 0)
    const isCollapsed = collapsedNodes[node.id] ?? true
    const isSelected = selectedNode?.id === node.id

    return (
      <div key={node.id} className="select-none text-xs">
        <div
          onClick={() => setSelectedNode(node)}
          style={{ paddingLeft: `${depth * 18 + 4}px` }}
          className={cn(
            'group flex h-6 cursor-pointer items-center gap-1.5 rounded-xs pr-2 transition-colors',
            isSelected
              ? 'bg-[#e5f1fb] text-[#004b99] dark:bg-[#132c4d] dark:text-sky-300 font-medium'
              : 'text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/60',
          )}
        >
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                toggleNode(node.id)
              }}
              className="flex h-4 w-4 shrink-0 items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400"
            >
              {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
            </button>
          ) : (
            <span className="w-4 shrink-0" />
          )}

          {/* Node Icon */}
          {node.nodeType === 'folder' || node.nodeType === 'object' ? (
            <Box
              size={14}
              className="shrink-0 text-slate-700 dark:text-slate-300 fill-slate-300/40 dark:fill-slate-600/40"
            />
          ) : node.nodeType === 'method' ? (
            <Code2 size={13} className="shrink-0 text-slate-800 dark:text-slate-200 font-bold" />
          ) : (
            <div className="h-2.5 w-2.5 shrink-0 rounded-2xs bg-slate-700 dark:bg-slate-300" />
          )}

          <span className="truncate">{node.name}</span>
        </div>

        {hasChildren && !isCollapsed && <div>{node.children!.map((child) => renderTreeItem(child, depth + 1))}</div>}
      </div>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="fixed top-[50%] left-[50%] z-50 flex h-[620px] w-[960px] max-w-[96vw] -translate-x-1/2 -translate-y-1/2 flex-col rounded-sm border border-slate-300 bg-white p-0 shadow-2xl dark:border-slate-700 dark:bg-[#1a2332] overflow-hidden"
      >
        {/* Title Bar */}
        <div className="flex h-10 shrink-0 items-center justify-between bg-[#2a303c] px-4 text-white select-none">
          <DialogTitle className="text-sm font-semibold tracking-wide text-white">IO Handler Browser</DialogTitle>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="flex h-7 w-7 items-center justify-center rounded text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Toolbar Bar */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-slate-50/80 px-4 dark:border-slate-700/60 dark:bg-[#1f2838]">
          <div className="flex items-center gap-3">
            <div className="flex flex-col">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-none mb-1">IO Handler</span>
              <div className="flex h-7 items-center gap-1.5 rounded-sm border border-slate-300 bg-white px-2.5 text-xs text-slate-800 shadow-2xs dark:border-slate-600 dark:bg-[#161f2e] dark:text-slate-200">
                <span>{connectionName}</span>
                <ChevronDown size={13} className="text-slate-400" />
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              onClick={handleRefresh}
              title="Làm mới"
              className="mt-3.5 h-7 w-7 border-slate-300 bg-white text-slate-700 dark:border-slate-600 dark:bg-[#161f2e] dark:text-slate-300"
            >
              <RefreshCw size={13} className={cn(refreshing && 'animate-spin')} />
            </Button>

            <div className="ml-2 flex flex-col mt-1">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">WebIQ OPC-UA Extension</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Provides access to OPC-UA variables and methods ({endpoint})
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">Connectivity Status</span>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">connected</span>
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-xs shadow-emerald-500/50" />
            </div>
          </div>
        </div>

        {/* Two Column Layout */}
        <div className="flex min-h-0 flex-1 divide-x divide-slate-200 dark:divide-slate-700/70 bg-white dark:bg-[#161f2e]">
          {/* Left Tree Column */}
          <div className="min-h-0 w-[58%] overflow-y-auto p-3 font-sans">
            {DEFAULT_BROWSER_TREE.map((rootNode) => renderTreeItem(rootNode, 0))}
          </div>

          {/* Right Details Column */}
          <div className="min-h-0 flex-1 overflow-y-auto p-5 font-sans space-y-4 bg-slate-50/40 dark:bg-[#1a2332]/50">
            {/* Display Name */}
            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Display Name</div>
              <div className="text-xs text-slate-900 dark:text-white pb-1.5 font-medium">
                {selectedNode ? selectedNode.displayName : '<Display Name>'}
              </div>
              <div className="h-px w-full bg-sky-400/70 dark:bg-sky-500/60" />
            </div>

            {/* Type */}
            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Type</div>
              <div className="text-xs text-slate-900 dark:text-white pb-1.5 font-medium">
                {selectedNode ? selectedNode.typeLabel : '<Type>'}
              </div>
              <div className="h-px w-full bg-sky-400/70 dark:bg-sky-500/60" />
            </div>

            {/* Browse Name */}
            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">Browse Name</div>
              <div className="grid grid-cols-[90px_1fr] gap-y-1.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Node</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  {selectedNode?.browseName?.node ?? '<Node>'}
                </span>
                <span className="text-slate-500 dark:text-slate-400">Namespace</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  {selectedNode?.browseName?.namespace ?? '<Namespace>'}
                </span>
              </div>
              <div className="mt-2 h-px w-full bg-sky-400/70 dark:bg-sky-500/60" />
            </div>

            {/* Data Type */}
            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">Data Type</div>
              <div className="grid grid-cols-[90px_1fr] gap-y-1.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Type</span>
                <span className="text-slate-900 dark:text-slate-100">{selectedNode?.dataType?.type ?? '<Type>'}</span>
                <span className="text-slate-500 dark:text-slate-400">Extended Type</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {selectedNode?.dataType?.extendedType ?? '<Ext. Type>'}
                </span>
              </div>
              <div className="mt-2 h-px w-full bg-sky-400/70 dark:bg-sky-500/60" />
            </div>

            {/* Identifier */}
            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">Identifier</div>
              <div className="grid grid-cols-[90px_1fr] gap-y-1.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Node</span>
                <span className="font-mono text-slate-900 dark:text-slate-100 break-all">
                  {selectedNode?.identifier?.node ?? '<Node>'}
                </span>
                <span className="text-slate-500 dark:text-slate-400">Namespace</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  {selectedNode?.identifier?.namespace ?? '<Namespace>'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Bar */}
        <div className="flex h-12 shrink-0 items-center justify-end border-t border-slate-200 bg-slate-50 px-4 dark:border-slate-700/60 dark:bg-[#1f2838]">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-8 border-slate-300 bg-white px-5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:bg-[#161f2e] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
