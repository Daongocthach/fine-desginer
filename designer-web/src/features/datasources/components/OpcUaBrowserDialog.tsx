import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, ChevronRight, CircleDot, Folder, FolderOpen, RefreshCw, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { toast } from '@/components/ui/sonner'
import { useCreateTag, useProjectTags } from '@/features/tags/use-tags'
import { cn } from '@/lib/utils'
import type { Datasource, OpcUaBrowseNode } from '../datasource.types'
import { useBrowseOpcUa } from '../use-datasources'

interface OpcUaBrowserDialogProps {
  datasource: Datasource | null
  projectId: string
  canCreateTag: boolean
  onClose: () => void
}

const ROOT_NODE_KEY = '__objects_root__'

const ROOT_OBJECTS_NODE: OpcUaBrowseNode = {
  nodeId: 'i=85',
  browseName: '0:Objects',
  displayName: 'Objects',
  nodeClass: 'Folder',
  dataType: null,
  hasChildren: true,
  readable: true,
  writable: false,
}

function isVariable(node: OpcUaBrowseNode) {
  return node.nodeClass.toUpperCase() === 'VARIABLE'
}

function isImportableVariable(node: OpcUaBrowseNode) {
  return isVariable(node) && Boolean(node.readable || node.writable)
}

function canBrowse(node: OpcUaBrowseNode) {
  return node.hasChildren ?? ['OBJECT', 'VIEW', 'FOLDER'].includes(node.nodeClass.toUpperCase())
}

function responseName(node: OpcUaBrowseNode) {
  const value = node.displayName.trim() || node.browseName.replace(/^\d+:/, '').trim() || node.nodeId
  return value.slice(0, 150)
}

function parseBrowseName(node?: OpcUaBrowseNode | null) {
  if (!node) return { node: '<Node>', namespace: '<Namespace>' }
  const raw = node.browseName || ''
  const match = /^(\d+):(.*)$/.exec(raw)
  if (match) {
    return { namespace: match[1], node: match[2] }
  }
  return { namespace: '0', node: raw || node.displayName || '<Node>' }
}

function parseIdentifier(node?: OpcUaBrowseNode | null) {
  if (!node) return { node: '<Node>', namespace: '<Namespace>' }
  const raw = node.nodeId || ''
  const nsMatch = /ns=(\d+);(.*)$/.exec(raw)
  if (nsMatch) {
    return { namespace: nsMatch[1], node: nsMatch[2] }
  }
  return { namespace: '0', node: raw || '<Node>' }
}

function getNodeTypeLabel(node: OpcUaBrowseNode | null | undefined, t: TFunction) {
  if (!node) return t('ioBrowser.noneType', '<Type>')
  const cls = (node.nodeClass || '').toUpperCase()
  if (cls === 'VARIABLE') return t('ioBrowser.nodeTypeVariable', 'Variable')
  if (cls === 'OBJECT') return t('ioBrowser.nodeTypeObject', 'Object')
  if (cls === 'METHOD') return t('ioBrowser.nodeTypeMethod', 'Method')
  if (cls === 'VIEW') return t('ioBrowser.nodeTypeView', 'View')
  if (cls === 'FOLDER') return t('ioBrowser.nodeTypeFolder', 'FolderType')
  return node.nodeClass || 'Object'
}

function accessFor(node: OpcUaBrowseNode) {
  if (node.readable && node.writable) return 'READ_WRITE'
  if (node.writable) return 'WRITE'
  return 'READ'
}

function tagFromNode(node: OpcUaBrowseNode, name: string) {
  return {
    externalId: node.nodeId,
    name,
    address: node.nodeId,
    dataType: node.dataType && node.dataType.length <= 50 ? node.dataType : 'CUSTOM',
    access: accessFor(node),
    metadata: {
      protocol: 'OPC_UA',
      browseName: node.browseName,
      displayName: node.displayName,
      nodeClass: node.nodeClass,
      dataTypeNodeId: node.dataTypeNodeId,
      path: node.path,
    },
  }
}

export function OpcUaBrowserDialog({ datasource, projectId, canCreateTag, onClose }: OpcUaBrowserDialogProps) {
  const { t } = useTranslation()
  const datasourceId = datasource?.id ?? null
  const [childrenByParent, setChildrenByParent] = useState<Record<string, OpcUaBrowseNode[]>>({})
  const [expandedNodeIds, setExpandedNodeIds] = useState<string[]>([])
  const [loadingNodeIds, setLoadingNodeIds] = useState<string[]>([])
  const [selectedNode, setSelectedNode] = useState<OpcUaBrowseNode | null>(ROOT_OBJECTS_NODE)
  const [objectsExpanded, setObjectsExpanded] = useState(true)
  const [tagName, setTagName] = useState('')
  const [truncated, setTruncated] = useState(false)
  const [error, setError] = useState('')
  const treeSessionRef = useRef(0)
  const activeDatasourceIdRef = useRef<string | null>(null)
  const { mutateAsync: browseNodes } = useBrowseOpcUa()
  const createTag = useCreateTag()
  const tagsQuery = useProjectTags(projectId, Boolean(datasourceId))
  const createdNodeIds = useMemo(
    () =>
      new Set((tagsQuery.data ?? []).filter((tag) => tag.datasourceId === datasourceId).map((tag) => tag.externalId)),
    [datasourceId, tagsQuery.data],
  )

  const loadChildren = useCallback(
    async (targetId: string, parentNodeId?: string, session = treeSessionRef.current) => {
      const parentKey = parentNodeId ?? ROOT_NODE_KEY
      setLoadingNodeIds((current) => (current.includes(parentKey) ? current : [...current, parentKey]))
      setError('')

      try {
        const result = await browseNodes({ id: targetId, nodeId: parentNodeId })
        if (session !== treeSessionRef.current || activeDatasourceIdRef.current !== targetId) return
        setChildrenByParent((current) => ({ ...current, [parentKey]: result.nodes }))
        setTruncated((current) => current || result.truncated)
      } catch (browseError) {
        if (session !== treeSessionRef.current || activeDatasourceIdRef.current !== targetId) return
        setError(
          browseError instanceof Error
            ? browseError.message
            : t('ioBrowser.cannotBrowse', 'Không thể duyệt OPC UA nodes.'),
        )
      } finally {
        if (session === treeSessionRef.current) {
          setLoadingNodeIds((current) => current.filter((nodeId) => nodeId !== parentKey))
        }
      }
    },
    [browseNodes, t],
  )

  useEffect(() => {
    if (!datasourceId) {
      activeDatasourceIdRef.current = null
      return
    }

    const session = ++treeSessionRef.current
    activeDatasourceIdRef.current = datasourceId
    const timer = window.setTimeout(() => {
      setChildrenByParent({})
      setExpandedNodeIds([])
      setLoadingNodeIds([])
      setSelectedNode(ROOT_OBJECTS_NODE)
      setObjectsExpanded(true)
      setTagName('')
      setTruncated(false)
      setError('')
      void loadChildren(datasourceId, undefined, session)
    }, 0)

    return () => {
      window.clearTimeout(timer)
      if (activeDatasourceIdRef.current === datasourceId) activeDatasourceIdRef.current = null
    }
  }, [datasourceId, loadChildren])

  const toggleNode = (node: OpcUaBrowseNode) => {
    if (!datasourceId || !canBrowse(node)) return

    if (expandedNodeIds.includes(node.nodeId)) {
      setExpandedNodeIds((current) => current.filter((nodeId) => nodeId !== node.nodeId))
      return
    }

    setExpandedNodeIds((current) => [...current, node.nodeId])
    if (!Object.prototype.hasOwnProperty.call(childrenByParent, node.nodeId)) {
      void loadChildren(datasourceId, node.nodeId)
    }
  }

  const refreshTree = () => {
    if (!datasourceId) return
    const session = ++treeSessionRef.current
    setChildrenByParent({})
    setExpandedNodeIds([])
    setLoadingNodeIds([])
    setSelectedNode(ROOT_OBJECTS_NODE)
    setObjectsExpanded(true)
    setTruncated(false)
    setError('')
    void loadChildren(datasourceId, undefined, session)
  }

  const submitTag = async () => {
    if (!datasource || !selectedNode) return
    const resolvedName = tagName.trim() || responseName(selectedNode)

    try {
      await createTag.mutateAsync({
        projectId,
        datasourceId: datasource.id,
        ...tagFromNode(selectedNode, resolvedName),
      })
      toast.success(t('ioBrowser.tagCreated', 'Đã tạo tag “{{name}}”.', { name: resolvedName }))
    } catch (createError) {
      toast.error(
        createError instanceof Error
          ? createError.message
          : t('ioBrowser.tagCreateFailed', 'Không thể tạo tag OPC UA.'),
      )
    }
  }

  const browseNameInfo = parseBrowseName(selectedNode)
  const identifierInfo = parseIdentifier(selectedNode)

  const renderTreeNodes = (nodes: OpcUaBrowseNode[], depth = 1) =>
    nodes.map((node) => {
      const browseable = canBrowse(node)
      const expanded = expandedNodeIds.includes(node.nodeId)
      const loadingChildren = loadingNodeIds.includes(node.nodeId)
      const childrenLoaded = Object.prototype.hasOwnProperty.call(childrenByParent, node.nodeId)
      const children = childrenByParent[node.nodeId] ?? []
      const created = createdNodeIds.has(node.nodeId)
      const isSelected = selectedNode?.nodeId === node.nodeId

      if (browseable) {
        return (
          <div key={node.nodeId}>
            <div
              role="treeitem"
              aria-level={depth + 1}
              aria-expanded={expanded}
              onClick={() => setSelectedNode(node)}
              className={cn(
                'group flex h-8 items-center gap-1.5 rounded-md px-2 text-xs hover:bg-muted/50 cursor-pointer select-none transition-colors',
                isSelected && 'bg-primary/10 text-primary font-semibold',
              )}
              style={{ paddingLeft: `${8 + depth * 16}px` }}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  toggleNode(node)
                }}
                className="flex h-5 w-5 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground"
              >
                {loadingChildren ? (
                  <RefreshCw size={12} className="animate-spin" />
                ) : expanded ? (
                  <ChevronDown size={14} />
                ) : (
                  <ChevronRight size={14} />
                )}
              </button>

              <span className="flex h-5 w-5 shrink-0 items-center justify-center text-amber-500">
                {expanded ? <FolderOpen size={15} /> : <Folder size={15} />}
              </span>

              <span className="min-w-0 flex-1 truncate font-medium text-foreground">{responseName(node)}</span>
            </div>

            {expanded && (
              <div role="group">
                {loadingChildren ? null : children.length > 0 ? (
                  renderTreeNodes(children, depth + 1)
                ) : childrenLoaded ? (
                  <div
                    className="py-1 text-[11px] text-muted-foreground"
                    style={{ paddingLeft: `${8 + (depth + 1) * 16 + 24}px` }}
                  >
                    {t('ioBrowser.emptyFolder', '(Trống)')}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        )
      }

      // Variable node
      return (
        <div key={node.nodeId}>
          <div
            role="treeitem"
            aria-level={depth + 1}
            onClick={() => {
              setSelectedNode(node)
              setTagName(responseName(node))
            }}
            className={cn(
              'group flex h-8 items-center gap-1.5 rounded-md px-2 text-xs hover:bg-muted/40 cursor-pointer select-none transition-colors',
              isSelected && 'bg-primary/10 text-primary font-semibold',
            )}
            style={{ paddingLeft: `${8 + depth * 16 + 24}px` }}
          >
            <span className="flex h-5 w-5 shrink-0 items-center justify-center text-sky-500">
              <CircleDot size={13} />
            </span>

            <span className="min-w-0 flex-1 truncate text-foreground font-medium" title={responseName(node)}>
              {responseName(node)}
            </span>

            {created && (
              <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0 ml-auto pr-1">
                <Check size={12} />
              </span>
            )}
          </div>
        </div>
      )
    })

  const rootNodes = childrenByParent[ROOT_NODE_KEY] ?? []
  const rootLoading = loadingNodeIds.includes(ROOT_NODE_KEY)

  return (
    <Dialog open={datasource !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        className="flex h-[620px] max-h-[92vh] w-[980px] max-w-[96vw] flex-col gap-0 overflow-hidden rounded-xl p-0 focus:outline-none border-0 shadow-2xl"
      >
        {/* Title Bar */}
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-border bg-slate-100 dark:bg-slate-850 px-4 text-foreground select-none">
          <DialogTitle className="text-sm font-semibold tracking-wide text-foreground">
            {t('ioBrowser.title', 'IO Handler Browser')}
          </DialogTitle>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('ioBrowser.closeAria', 'Đóng')}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Toolbar Bar */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-muted/30 px-4">
          <div className="flex items-center gap-3">
            <div className="flex flex-col">
              <span className="text-[10px] text-muted-foreground leading-none mb-1">
                {t('ioBrowser.ioHandler', 'IO Handler')}
              </span>
              <div
                title={datasource?.name || 'OPC UA'}
                className="flex h-7 w-72 items-center justify-between rounded-md border border-input bg-background px-2.5 text-xs text-foreground shadow-2xs"
              >
                <span className="font-medium truncate">{datasource?.name || 'OPC UA'}</span>
                <ChevronDown size={13} className="text-muted-foreground shrink-0 ml-1.5" />
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              onClick={refreshTree}
              disabled={!datasource || rootLoading}
              title={t('ioBrowser.refresh', 'Làm mới')}
              aria-label={t('ioBrowser.refresh', 'Làm mới')}
              className="mt-3.5 h-7 w-7"
            >
              <RefreshCw size={13} className={rootLoading ? 'animate-spin' : ''} />
            </Button>
          </div>

          <div className="flex items-center">
            <Badge variant="active" shape="pill" className="gap-1.5 font-medium lowercase">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-xs shadow-emerald-500/50" />
              {t('ioBrowser.connected', 'connected')}
            </Badge>
          </div>
        </div>

        {/* Main Two-Column Layout */}
        <div className="flex min-h-0 flex-1 divide-x divide-border bg-background">
          {/* Left Column: Tree */}
          <div className="min-h-0 w-[58%] flex flex-col">
            {truncated && (
              <div
                role="alert"
                className="m-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-300"
              >
                {t(
                  'ioBrowser.truncatedWarning',
                  'Một cấp dữ liệu đã đạt giới hạn an toàn. Hãy mở từng Object con để xem tiếp.',
                )}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="m-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs text-destructive"
              >
                {error}
              </div>
            )}

            <ScrollArea className="min-h-0 flex-1 p-2">
              <div role="tree" aria-label={t('ioBrowser.treeAria', 'Cây dữ liệu OPC UA')} className="space-y-0.5">
                {/* Outermost Root Node: Objects */}
                <div>
                  <div
                    role="treeitem"
                    aria-expanded={objectsExpanded}
                    onClick={() => setSelectedNode(ROOT_OBJECTS_NODE)}
                    className={cn(
                      'group flex h-8 items-center gap-1.5 rounded-md px-2 text-xs hover:bg-muted/50 cursor-pointer select-none transition-colors',
                      selectedNode?.nodeId === ROOT_OBJECTS_NODE.nodeId && 'bg-primary/10 text-primary font-semibold',
                    )}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setObjectsExpanded(!objectsExpanded)
                      }}
                      className="flex h-5 w-5 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground"
                    >
                      {rootLoading && rootNodes.length === 0 ? (
                        <RefreshCw size={12} className="animate-spin" />
                      ) : objectsExpanded ? (
                        <ChevronDown size={14} />
                      ) : (
                        <ChevronRight size={14} />
                      )}
                    </button>

                    <span className="flex h-5 w-5 shrink-0 items-center justify-center text-amber-500">
                      {objectsExpanded ? <FolderOpen size={15} /> : <Folder size={15} />}
                    </span>

                    <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                      {t('ioBrowser.objectsRoot', 'Objects')}
                    </span>
                  </div>

                  {/* Children under Objects */}
                  {objectsExpanded && (
                    <div role="group">
                      {rootLoading && rootNodes.length === 0 ? (
                        <div className="py-2 text-[11px] text-muted-foreground flex items-center gap-2 pl-9">
                          <RefreshCw size={12} className="animate-spin" />{' '}
                          {t('ioBrowser.loadingList', 'Đang tải danh sách…')}
                        </div>
                      ) : rootNodes.length === 0 ? (
                        <div className="py-2 text-[11px] text-muted-foreground pl-9">
                          {error
                            ? t('ioBrowser.loadListError', 'Không thể tải danh sách.')
                            : t('ioBrowser.noChildNodes', '(Không có node con)')}
                        </div>
                      ) : (
                        renderTreeNodes(rootNodes, 1)
                      )}
                    </div>
                  )}
                </div>
              </div>
            </ScrollArea>
          </div>

          {/* Right Column: Properties Panel */}
          <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-4 bg-muted/15">
            {/* Display Name */}
            <div>
              <div className="text-xs font-semibold text-muted-foreground mb-1">
                {t('ioBrowser.displayName', 'Display Name')}
              </div>
              <div className="text-xs font-medium text-foreground pb-1.5 truncate">
                {selectedNode
                  ? selectedNode.displayName || selectedNode.browseName
                  : t('ioBrowser.noneDisplayName', '<Display Name>')}
              </div>
              <div className="h-px w-full bg-sky-400/60 dark:bg-sky-500/50" />
            </div>

            {/* Type */}
            <div>
              <div className="text-xs font-semibold text-muted-foreground mb-1">{t('ioBrowser.type', 'Type')}</div>
              <div className="text-xs font-medium text-foreground pb-1.5">{getNodeTypeLabel(selectedNode, t)}</div>
              <div className="h-px w-full bg-sky-400/60 dark:bg-sky-500/50" />
            </div>

            {/* Browse Name */}
            <div>
              <div className="text-xs font-semibold text-muted-foreground mb-1.5">
                {t('ioBrowser.browseName', 'Browse Name')}
              </div>
              <div className="grid grid-cols-[90px_1fr] gap-y-1 text-xs">
                <span className="text-muted-foreground">{t('ioBrowser.node', 'Node')}</span>
                <span className="font-mono text-foreground truncate">{browseNameInfo.node}</span>
                <span className="text-muted-foreground">{t('ioBrowser.namespace', 'Namespace')}</span>
                <span className="font-mono text-foreground">{browseNameInfo.namespace}</span>
              </div>
              <div className="mt-2 h-px w-full bg-sky-400/60 dark:bg-sky-500/50" />
            </div>

            {/* Data Type */}
            <div>
              <div className="text-xs font-semibold text-muted-foreground mb-1.5">
                {t('ioBrowser.dataType', 'Data Type')}
              </div>
              <div className="grid grid-cols-[90px_1fr] gap-y-1 text-xs">
                <span className="text-muted-foreground">{t('ioBrowser.type', 'Type')}</span>
                <span className="font-mono text-foreground">
                  {selectedNode?.dataType || t('ioBrowser.none', '<None>')}
                </span>
                <span className="text-muted-foreground">{t('ioBrowser.extendedType', 'Extended Type')}</span>
                <span className="font-mono text-foreground">{t('ioBrowser.none', '<None>')}</span>
              </div>
              <div className="mt-2 h-px w-full bg-sky-400/60 dark:bg-sky-500/50" />
            </div>

            {/* Identifier */}
            <div>
              <div className="text-xs font-semibold text-muted-foreground mb-1.5">
                {t('ioBrowser.identifier', 'Identifier')}
              </div>
              <div className="grid grid-cols-[90px_1fr] gap-y-1 text-xs">
                <span className="text-muted-foreground">{t('ioBrowser.node', 'Node')}</span>
                <span className="font-mono text-foreground break-all">{identifierInfo.node}</span>
                <span className="text-muted-foreground">{t('ioBrowser.namespace', 'Namespace')}</span>
                <span className="font-mono text-foreground">{identifierInfo.namespace}</span>
              </div>
            </div>

            {/* Tag Creation Action */}
            {selectedNode && isImportableVariable(selectedNode) && canCreateTag && (
              <div className="pt-2">
                {createdNodeIds.has(selectedNode.nodeId) ? (
                  <div className="flex items-center gap-1.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    <Check size={14} /> {t('ioBrowser.linkedTagSuccess', 'Đã liên kết biến này thành tag dự án')}
                  </div>
                ) : (
                  <div className="rounded-md border border-border bg-card p-3 space-y-2 shadow-2xs">
                    <span className="text-xs font-semibold text-foreground">
                      {t('ioBrowser.createProjectTag', 'Tạo tag dự án')}
                    </span>
                    <div className="space-y-1.5">
                      <Label htmlFor="right-tag-name" className="text-[11px] text-muted-foreground">
                        {t('ioBrowser.tagName', 'Tên tag')}
                      </Label>
                      <div className="flex gap-2">
                        <Input
                          id="right-tag-name"
                          value={tagName}
                          onChange={(e) => setTagName(e.target.value)}
                          placeholder={t('ioBrowser.tagNamePlaceholder', 'Nhập tên tag...')}
                          className="h-8 text-xs flex-1 font-mono"
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={submitTag}
                          disabled={createTag.isPending || !tagName.trim()}
                          className="h-8 px-3 text-xs shrink-0"
                        >
                          {createTag.isPending
                            ? t('ioBrowser.creatingTag', 'Đang tạo…')
                            : t('ioBrowser.createTagBtn', 'Tạo tag')}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
