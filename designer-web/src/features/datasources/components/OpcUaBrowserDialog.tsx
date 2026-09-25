import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CheckSquare2, ChevronRight, CircleDot, Folder, RefreshCw, Tag as TagIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import { useCreateTag, useCreateTags } from '@/features/tags/use-tags'
import type { Datasource, OpcUaBrowseNode } from '../datasource.types'
import { useBrowseOpcUa } from '../use-datasources'

interface OpcUaBrowserDialogProps {
  datasource: Datasource | null
  projectId: string
  canCreateTag: boolean
  onClose: () => void
}

interface BrowseLocation {
  nodeId?: string
  label: string
}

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

function tagFromNode(node: OpcUaBrowseNode, name?: string) {
  return {
    externalId: node.nodeId,
    ...(name ? { name } : {}),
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
  const [locations, setLocations] = useState<BrowseLocation[]>([{ label: 'Objects' }])
  const [nodes, setNodes] = useState<OpcUaBrowseNode[]>([])
  const [selectedVariable, setSelectedVariable] = useState<OpcUaBrowseNode | null>(null)
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([])
  const [bulkMode, setBulkMode] = useState(false)
  const [truncated, setTruncated] = useState(false)
  const [tagName, setTagName] = useState('')
  const [error, setError] = useState('')
  const requestIdRef = useRef(0)
  const { mutateAsync: browseNodes, isPending: loading } = useBrowseOpcUa()
  const createTag = useCreateTag()
  const createTags = useCreateTags()
  const defaultTagName = useMemo(() => (selectedVariable ? responseName(selectedVariable) : ''), [selectedVariable])

  const loadNodes = useCallback(
    async (target: Datasource, nodeId?: string) => {
      const requestId = ++requestIdRef.current
      setError('')
      try {
        const result = await browseNodes({ id: target.id, nodeId })
        if (requestId !== requestIdRef.current) return
        setNodes(result.nodes)
        setBulkMode(false)
        setSelectedNodeIds([])
        setTruncated(result.truncated)
      } catch (browseError) {
        if (requestId !== requestIdRef.current) return
        setNodes([])
        setError(browseError instanceof Error ? browseError.message : 'Không thể duyệt OPC UA nodes.')
      }
    },
    [browseNodes],
  )

  useEffect(() => {
    if (!datasource) return
    const timer = window.setTimeout(() => {
      setLocations([{ label: 'Objects' }])
      setSelectedVariable(null)
      setTagName('')
      void loadNodes(datasource)
    }, 0)
    return () => {
      requestIdRef.current += 1
      window.clearTimeout(timer)
    }
  }, [datasource, loadNodes])

  const navigateTo = (node: OpcUaBrowseNode) => {
    if (!datasource) return
    setLocations((current) => [...current, { nodeId: node.nodeId, label: responseName(node) }])
    setSelectedVariable(null)
    setTagName('')
    void loadNodes(datasource, node.nodeId)
  }

  const navigateToBreadcrumb = (index: number) => {
    if (!datasource) return
    const location = locations[index]
    setLocations((current) => current.slice(0, index + 1))
    setSelectedVariable(null)
    setTagName('')
    void loadNodes(datasource, location.nodeId)
  }

  const selectVariable = (node: OpcUaBrowseNode) => {
    setSelectedVariable(node)
    setTagName('')
  }

  const loadAllVariables = async () => {
    if (!datasource) return
    const nodeId = locations.at(-1)?.nodeId
    if (!nodeId) return
    const requestId = ++requestIdRef.current
    setError('')
    setSelectedVariable(null)
    setTagName('')
    try {
      const result = await browseNodes({ id: datasource.id, nodeId, recursive: true })
      if (requestId !== requestIdRef.current) return
      const variables = result.nodes.filter(isVariable)
      setNodes(variables)
      setBulkMode(true)
      setSelectedNodeIds(variables.filter(isImportableVariable).map((node) => node.nodeId))
      setTruncated(result.truncated)
    } catch (browseError) {
      if (requestId !== requestIdRef.current) return
      setError(browseError instanceof Error ? browseError.message : 'Không thể tải toàn bộ OPC UA Variable.')
    }
  }

  const toggleBulkNode = (node: OpcUaBrowseNode) => {
    if (!isImportableVariable(node)) return
    setSelectedNodeIds((current) =>
      current.includes(node.nodeId) ? current.filter((value) => value !== node.nodeId) : [...current, node.nodeId],
    )
  }

  const submitBulkTags = async () => {
    if (!datasource || selectedNodeIds.length === 0) return
    const requestId = requestIdRef.current
    const selected = nodes.filter((node) => selectedNodeIds.includes(node.nodeId) && isImportableVariable(node))
    try {
      const created = await createTags.mutateAsync({
        projectId,
        datasourceId: datasource.id,
        tags: selected.map((node) => tagFromNode(node)),
      })
      toast.success(`Đã tạo ${created.length} tag OPC UA.`)
      if (requestId === requestIdRef.current) setSelectedNodeIds([])
    } catch (createError) {
      toast.error(createError instanceof Error ? createError.message : 'Không thể tạo các tag OPC UA.')
    }
  }

  const submitTag = async () => {
    if (!datasource || !selectedVariable) return
    const requestedName = tagName.trim()
    const resolvedName = requestedName || responseName(selectedVariable)
    try {
      await createTag.mutateAsync({
        projectId,
        datasourceId: datasource.id,
        ...tagFromNode(selectedVariable, requestedName || undefined),
      })
      toast.success(`Đã tạo tag “${resolvedName}”.`)
      setSelectedVariable(null)
      setTagName('')
    } catch (createError) {
      toast.error(createError instanceof Error ? createError.message : 'Không thể tạo tag OPC UA.')
    }
  }

  const currentNodeId = locations.at(-1)?.nodeId

  return (
    <Dialog open={datasource !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[88vh] max-w-4xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Duyệt dữ liệu OPC UA</DialogTitle>
          <DialogDescription>
            {datasource
              ? `Mở Object và chọn Variable từ “${datasource.name}” để tạo tag.`
              : 'Chọn Variable để tạo tag.'}
          </DialogDescription>
        </DialogHeader>

        <nav
          aria-label="Đường dẫn OPC UA node"
          className="flex min-h-9 flex-wrap items-center gap-1 rounded-md bg-muted/60 px-2 py-1"
        >
          {locations.map((location, index) => (
            <span key={`${location.nodeId ?? 'root'}-${index}`} className="flex items-center gap-1">
              {index > 0 && <ChevronRight size={12} className="text-muted-foreground" aria-hidden="true" />}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => navigateToBreadcrumb(index)}
                disabled={loading || index === locations.length - 1}
                className="h-7 max-w-44 px-2 text-xs"
                title={location.label}
              >
                <span className="truncate">{location.label}</span>
              </Button>
            </span>
          ))}
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            {bulkMode
              ? `Đã tìm thấy ${nodes.length} Variable trong Object và các Object con.`
              : 'Mở một Object để xem trực tiếp hoặc lấy toàn bộ Variable bên trong.'}
          </p>
          {currentNodeId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadAllVariables()}
              disabled={loading}
              className="gap-1.5"
            >
              <CheckSquare2 size={14} /> Lấy tất cả Variable
            </Button>
          )}
        </div>

        {truncated && (
          <div
            role="alert"
            className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300"
          >
            Kết quả đã đạt giới hạn an toàn 500 node hoặc 20 cấp. Hãy mở Object con để lấy phần còn lại.
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {error}
          </div>
        )}

        <ScrollArea className="min-h-72 flex-1 rounded-md border">
          {loading ? (
            <div className="flex min-h-72 items-center justify-center gap-2 text-sm text-muted-foreground">
              <RefreshCw size={16} className="animate-spin" /> Đang tải nodes…
            </div>
          ) : nodes.length === 0 ? (
            <div className="flex min-h-72 items-center justify-center text-sm text-muted-foreground">
              {error ? 'Không thể tải danh sách node.' : 'Object này không có node con.'}
            </div>
          ) : (
            <div className="divide-y">
              {nodes.map((node) => {
                const variable = isVariable(node)
                const selected = selectedVariable?.nodeId === node.nodeId
                return (
                  <div
                    key={node.nodeId}
                    className={`flex items-center gap-3 p-3 ${selected ? 'bg-primary/10' : 'hover:bg-muted/40'}`}
                  >
                    {bulkMode && variable && (
                      <Checkbox
                        checked={selectedNodeIds.includes(node.nodeId)}
                        onCheckedChange={() => toggleBulkNode(node)}
                        disabled={!isImportableVariable(node)}
                        aria-label={`Chọn tag ${responseName(node)}`}
                      />
                    )}
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                      {variable ? <CircleDot size={16} /> : <Folder size={16} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium">{responseName(node)}</p>
                        <Badge variant="secondary" className="text-[10px]">
                          {node.nodeClass}
                        </Badge>
                        {(node.dataType || node.dataTypeNodeId) && (
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {node.dataType || node.dataTypeNodeId}
                          </Badge>
                        )}
                      </div>
                      {bulkMode && node.path && node.path.length > 1 && (
                        <p className="mt-1 truncate text-xs text-muted-foreground" title={node.path.join(' / ')}>
                          {node.path.join(' / ')}
                        </p>
                      )}
                      <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground" title={node.nodeId}>
                        {node.nodeId}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {variable && !bulkMode && (
                        <Button
                          type="button"
                          size="sm"
                          variant={selected ? 'secondary' : 'default'}
                          onClick={() => selectVariable(node)}
                          disabled={!canCreateTag || !isImportableVariable(node)}
                          title={
                            !isImportableVariable(node)
                              ? 'Variable không có quyền đọc hoặc ghi'
                              : canCreateTag
                                ? 'Chọn Variable để tạo tag'
                                : 'Bạn không có quyền tạo tag'
                          }
                          className="h-8 gap-1.5"
                        >
                          <TagIcon size={13} /> Chọn
                        </Button>
                      )}
                      {!bulkMode && canBrowse(node) && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => navigateTo(node)}
                          disabled={loading}
                          className="h-8 gap-1"
                        >
                          Mở <ChevronRight size={13} />
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </ScrollArea>

        {bulkMode && canCreateTag && (
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/30 p-3">
            <div>
              <p className="text-sm font-medium">Tạo tag hàng loạt</p>
              <p className="text-xs text-muted-foreground">
                Đã chọn {selectedNodeIds.length}/{nodes.length} Variable. Tên tag lấy từ OPC UA response.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => void submitBulkTags()}
              disabled={createTags.isPending || selectedNodeIds.length === 0}
              className="gap-2"
            >
              <TagIcon size={15} />
              {createTags.isPending ? 'Đang tạo…' : `Tạo ${selectedNodeIds.length} tags`}
            </Button>
          </section>
        )}

        {selectedVariable && (
          <section className="rounded-md border bg-muted/30 p-3" aria-label="Tạo tag OPC UA">
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <div className="space-y-1.5">
                <Label htmlFor="opc-ua-tag-name">Tên tag (không bắt buộc)</Label>
                <Input
                  id="opc-ua-tag-name"
                  value={tagName}
                  onChange={(event) => setTagName(event.target.value)}
                  maxLength={150}
                  placeholder={defaultTagName}
                />
                <p className="text-xs text-muted-foreground">
                  Để trống sẽ dùng tên trả về từ OPC UA: <strong>{defaultTagName}</strong>
                </p>
              </div>
              <Button type="button" onClick={() => void submitTag()} disabled={createTag.isPending} className="gap-2">
                <TagIcon size={15} />
                {createTag.isPending ? 'Đang tạo…' : 'Tạo tag'}
              </Button>
            </div>
          </section>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => datasource && void loadNodes(datasource, currentNodeId)}
            disabled={loading || !datasource}
            className="gap-1.5"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
