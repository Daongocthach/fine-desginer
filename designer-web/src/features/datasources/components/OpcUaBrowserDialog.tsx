import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, ChevronRight, CircleDot, Folder, RefreshCw, Tag as TagIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { toast } from '@/components/ui/sonner'
import { useCreateTag } from '@/features/tags/use-tags'
import type { Datasource, OpcUaBrowseNode } from '../datasource.types'
import { useBrowseOpcUa } from '../use-datasources'

interface OpcUaBrowserDialogProps {
  datasource: Datasource | null
  projectId: string
  canCreateTag: boolean
  onClose: () => void
}

const ROOT_NODE_KEY = '__objects_root__'

function isVariable(node: OpcUaBrowseNode) {
  return node.nodeClass.toUpperCase() === 'VARIABLE'
}

function isImportableVariable(node: OpcUaBrowseNode) {
  return isVariable(node) && Boolean(node.readable || node.writable)
}

function canBrowse(node: OpcUaBrowseNode) {
  return node.hasChildren ?? ['OBJECT', 'VIEW'].includes(node.nodeClass.toUpperCase())
}

function responseName(node: OpcUaBrowseNode) {
  const value = node.displayName.trim() || node.browseName.replace(/^\d+:/, '').trim() || node.nodeId
  return value.slice(0, 150)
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
  const [childrenByParent, setChildrenByParent] = useState<Record<string, OpcUaBrowseNode[]>>({})
  const [expandedNodeIds, setExpandedNodeIds] = useState<string[]>([])
  const [loadingNodeIds, setLoadingNodeIds] = useState<string[]>([])
  const [createTarget, setCreateTarget] = useState<OpcUaBrowseNode | null>(null)
  const [createdNodeIds, setCreatedNodeIds] = useState<string[]>([])
  const [tagName, setTagName] = useState('')
  const [truncated, setTruncated] = useState(false)
  const [error, setError] = useState('')
  const treeSessionRef = useRef(0)
  const activeDatasourceIdRef = useRef<string | null>(null)
  const { mutateAsync: browseNodes } = useBrowseOpcUa()
  const createTag = useCreateTag()

  const loadChildren = useCallback(
    async (target: Datasource, parentNodeId?: string, session = treeSessionRef.current) => {
      const parentKey = parentNodeId ?? ROOT_NODE_KEY
      setLoadingNodeIds((current) => (current.includes(parentKey) ? current : [...current, parentKey]))
      setError('')

      try {
        const result = await browseNodes({ id: target.id, nodeId: parentNodeId })
        if (session !== treeSessionRef.current || activeDatasourceIdRef.current !== target.id) return
        setChildrenByParent((current) => ({ ...current, [parentKey]: result.nodes }))
        setTruncated((current) => current || result.truncated)
      } catch (browseError) {
        if (session !== treeSessionRef.current || activeDatasourceIdRef.current !== target.id) return
        setError(browseError instanceof Error ? browseError.message : 'Không thể duyệt OPC UA nodes.')
      } finally {
        if (session === treeSessionRef.current) {
          setLoadingNodeIds((current) => current.filter((nodeId) => nodeId !== parentKey))
        }
      }
    },
    [browseNodes],
  )

  useEffect(() => {
    if (!datasource) {
      activeDatasourceIdRef.current = null
      return
    }

    const session = ++treeSessionRef.current
    activeDatasourceIdRef.current = datasource.id
    const timer = window.setTimeout(() => {
      setChildrenByParent({})
      setExpandedNodeIds([])
      setLoadingNodeIds([])
      setCreateTarget(null)
      setCreatedNodeIds([])
      setTagName('')
      setTruncated(false)
      setError('')
      void loadChildren(datasource, undefined, session)
    }, 0)

    return () => {
      window.clearTimeout(timer)
      if (activeDatasourceIdRef.current === datasource.id) activeDatasourceIdRef.current = null
    }
  }, [datasource, loadChildren])

  const toggleNode = (node: OpcUaBrowseNode) => {
    if (!datasource || !canBrowse(node)) return

    if (expandedNodeIds.includes(node.nodeId)) {
      setExpandedNodeIds((current) => current.filter((nodeId) => nodeId !== node.nodeId))
      return
    }

    setExpandedNodeIds((current) => [...current, node.nodeId])
    if (!Object.prototype.hasOwnProperty.call(childrenByParent, node.nodeId)) {
      void loadChildren(datasource, node.nodeId)
    }
  }

  const refreshTree = () => {
    if (!datasource) return
    const session = ++treeSessionRef.current
    setChildrenByParent({})
    setExpandedNodeIds([])
    setLoadingNodeIds([])
    setTruncated(false)
    setError('')
    void loadChildren(datasource, undefined, session)
  }

  const openCreateTag = (node: OpcUaBrowseNode) => {
    if (!canCreateTag || !isImportableVariable(node) || createTag.isPending) return
    setCreateTarget(node)
    setTagName(responseName(node))
  }

  const closeCreateTag = () => {
    if (createTag.isPending) return
    setCreateTarget(null)
    setTagName('')
  }

  const submitTag = async () => {
    if (!datasource || !createTarget) return
    const resolvedName = tagName.trim() || responseName(createTarget)

    try {
      await createTag.mutateAsync({
        projectId,
        datasourceId: datasource.id,
        ...tagFromNode(createTarget, resolvedName),
      })
      setCreatedNodeIds((current) => [...new Set([...current, createTarget.nodeId])])
      toast.success(`Đã tạo tag “${resolvedName}”.`)
      setCreateTarget(null)
      setTagName('')
    } catch (createError) {
      toast.error(createError instanceof Error ? createError.message : 'Không thể tạo tag OPC UA.')
    }
  }

  const renderTreeNodes = (nodes: OpcUaBrowseNode[], depth = 0) =>
    nodes.map((node) => {
      const variable = isVariable(node)
      const browseable = canBrowse(node)
      const expanded = expandedNodeIds.includes(node.nodeId)
      const loadingChildren = loadingNodeIds.includes(node.nodeId)
      const childrenLoaded = Object.prototype.hasOwnProperty.call(childrenByParent, node.nodeId)
      const children = childrenByParent[node.nodeId] ?? []
      const created = createdNodeIds.includes(node.nodeId)
      const creatingThisNode = createTarget?.nodeId === node.nodeId

      return (
        <div key={node.nodeId}>
          <div
            role="treeitem"
            aria-level={depth + 1}
            aria-expanded={browseable ? expanded : undefined}
            className="group flex min-h-11 items-center gap-2 border-b border-border/60 pr-2 text-sm last:border-b-0 hover:bg-muted/25"
            style={{ paddingLeft: `${8 + depth * 20}px` }}
          >
            {browseable ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => toggleNode(node)}
                disabled={loadingChildren}
                className="h-7 w-7 shrink-0 rounded-md text-muted-foreground hover:text-foreground focus-visible:ring-1"
                aria-label={expanded ? `Thu gọn ${responseName(node)}` : `Mở ${responseName(node)}`}
              >
                {loadingChildren ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : expanded ? (
                  <ChevronDown size={15} />
                ) : (
                  <ChevronRight size={15} />
                )}
              </Button>
            ) : (
              <span className="h-7 w-7 shrink-0" aria-hidden="true" />
            )}

            <span className="flex h-7 w-7 shrink-0 items-center justify-center text-muted-foreground">
              {variable ? <CircleDot size={15} /> : <Folder size={15} />}
            </span>

            {browseable ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => toggleNode(node)}
                disabled={loadingChildren}
                className="h-auto min-w-0 flex-1 justify-start rounded-none bg-transparent p-0 text-left hover:bg-transparent focus-visible:ring-0"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate font-medium">{responseName(node)}</span>
                    <Badge variant="secondary" className="h-5 text-[10px] font-medium">
                      {node.nodeClass}
                    </Badge>
                  </span>
                  <span className="block truncate font-mono text-[10px] text-muted-foreground" title={node.nodeId}>
                    {node.nodeId}
                  </span>
                </span>
              </Button>
            ) : (
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate font-medium">{responseName(node)}</span>
                  {(node.dataType || node.dataTypeNodeId) && (
                    <Badge variant="outline" className="h-5 font-mono text-[10px] font-normal">
                      {node.dataType || node.dataTypeNodeId}
                    </Badge>
                  )}
                  <span className="text-[10px] uppercase text-muted-foreground">{accessFor(node)}</span>
                </span>
                <span className="block truncate font-mono text-[10px] text-muted-foreground" title={node.nodeId}>
                  {node.nodeId}
                </span>
              </span>
            )}

            {variable && (
              <Button
                type="button"
                size="sm"
                variant={created ? 'secondary' : 'default'}
                onClick={() => openCreateTag(node)}
                disabled={
                  !canCreateTag || !isImportableVariable(node) || createTag.isPending || creatingThisNode || created
                }
                title={
                  created
                    ? 'Tag đã được tạo trong phiên duyệt này'
                    : !isImportableVariable(node)
                      ? 'Variable không có quyền đọc hoặc ghi'
                      : canCreateTag
                        ? 'Tạo tag từ Variable này'
                        : 'Bạn không có quyền tạo tag'
                }
                className="h-7 shrink-0 gap-1.5 px-2.5 text-xs"
              >
                {created ? <Check size={13} /> : <TagIcon size={13} />}
                {created ? 'Đã tạo' : 'Tạo'}
              </Button>
            )}
          </div>

          {expanded && (
            <div role="group">
              {loadingChildren ? null : children.length > 0 ? (
                renderTreeNodes(children, depth + 1)
              ) : childrenLoaded ? (
                <div
                  className="border-b border-border/60 py-2 text-xs text-muted-foreground"
                  style={{ paddingLeft: `${44 + depth * 20}px` }}
                >
                  Không có node con.
                </div>
              ) : null}
            </div>
          )}
        </div>
      )
    })

  const rootNodes = childrenByParent[ROOT_NODE_KEY] ?? []
  const rootLoading = loadingNodeIds.includes(ROOT_NODE_KEY)

  return (
    <>
      <Dialog open={datasource !== null} onOpenChange={(open) => !open && !createTarget && onClose()}>
        <DialogContent className="flex max-h-[88vh] max-w-4xl flex-col gap-3 overflow-hidden rounded-md focus:outline-none">
          <DialogHeader>
            <DialogTitle>Duyệt dữ liệu OPC UA</DialogTitle>
            <DialogDescription>
              {datasource
                ? `Chọn từng Object để mở dữ liệu từ “${datasource.name}”.`
                : 'Chọn datasource để duyệt dữ liệu.'}
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
              <Folder size={14} className="shrink-0" />
              <span className="truncate font-medium text-foreground">Objects</span>
              <span>· Click Object để mở từng cấp</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={refreshTree}
              disabled={!datasource || rootLoading}
              className="h-8 shrink-0 gap-1.5"
            >
              <RefreshCw size={14} className={rootLoading ? 'animate-spin' : ''} /> Làm mới
            </Button>
          </div>

          {truncated && (
            <div
              role="alert"
              className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300"
            >
              Một cấp dữ liệu đã đạt giới hạn an toàn. Hãy mở từng Object con để xem tiếp.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {error}
            </div>
          )}

          <ScrollArea className="min-h-72 flex-1 rounded-md border border-border/70">
            {rootLoading && rootNodes.length === 0 ? (
              <div className="flex min-h-72 items-center justify-center gap-2 text-sm text-muted-foreground">
                <RefreshCw size={16} className="animate-spin" /> Đang tải dữ liệu…
              </div>
            ) : rootNodes.length === 0 ? (
              <div className="flex min-h-72 items-center justify-center text-sm text-muted-foreground">
                {error ? 'Không thể tải danh sách node.' : 'Objects không có node con.'}
              </div>
            ) : (
              <div role="tree" aria-label="Cây dữ liệu OPC UA" className="min-w-0">
                {renderTreeNodes(rootNodes)}
              </div>
            )}
          </ScrollArea>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose} disabled={createTag.isPending}>
              Đóng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={createTarget !== null} onOpenChange={(open) => !open && closeCreateTag()}>
        <DialogContent
          className="z-[70] max-w-md rounded-md focus:outline-none"
          showCloseButton={!createTag.isPending}
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void submitTag()
            }}
          >
            <DialogHeader>
              <DialogTitle>Tạo tag OPC UA</DialogTitle>
              <DialogDescription>
                Nhập tên dễ nhận biết cho Variable {createTarget ? `“${responseName(createTarget)}”` : ''}.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-5">
              <div className="space-y-1.5">
                <Label htmlFor="opc-ua-tag-name">Tên tag</Label>
                <Input
                  id="opc-ua-tag-name"
                  value={tagName}
                  onChange={(event) => setTagName(event.target.value)}
                  maxLength={150}
                  required
                  autoFocus
                  disabled={createTag.isPending}
                  className="focus-visible:border-primary focus-visible:ring-primary/20"
                />
              </div>
              {createTarget && (
                <div className="rounded-md bg-muted/50 px-3 py-2">
                  <p className="truncate text-xs font-medium">{createTarget.dataType || 'CUSTOM'}</p>
                  <p
                    className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground"
                    title={createTarget.nodeId}
                  >
                    {createTarget.nodeId}
                  </p>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeCreateTag} disabled={createTag.isPending}>
                Hủy
              </Button>
              <Button type="submit" disabled={createTag.isPending || !tagName.trim()} className="gap-1.5">
                <TagIcon size={14} />
                {createTag.isPending ? 'Đang tạo…' : 'Tạo tag'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
