import { useCallback, useEffect, useState } from 'react'
import { ChevronRight, CircleDot, Folder, RefreshCw, Tag as TagIcon } from 'lucide-react'
import { datasourcesApi } from '@/api/datasources.api'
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
import { ScrollArea } from '@/components/ui/scroll-area'
import type { Datasource, OpcUaBrowseNode } from '../datasource.types'

interface OpcUaBrowserDialogProps {
  datasource: Datasource | null
  canCreateTag: boolean
  onClose: () => void
  onSelectVariable: (node: OpcUaBrowseNode, datasource: Datasource) => void
}

interface BrowseLocation {
  nodeId?: string
  label: string
}

function isVariable(node: OpcUaBrowseNode) {
  return node.nodeClass.toUpperCase() === 'VARIABLE'
}

function canBrowse(node: OpcUaBrowseNode) {
  return node.hasChildren ?? ['OBJECT', 'VIEW'].includes(node.nodeClass.toUpperCase())
}

export function OpcUaBrowserDialog({ datasource, canCreateTag, onClose, onSelectVariable }: OpcUaBrowserDialogProps) {
  const [locations, setLocations] = useState<BrowseLocation[]>([{ label: 'Root' }])
  const [nodes, setNodes] = useState<OpcUaBrowseNode[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const loadNodes = useCallback(async (target: Datasource, nodeId?: string) => {
    setLoading(true)
    setError('')
    try {
      const result = await datasourcesApi.browseOpcUa(target.id, nodeId)
      setNodes(result.nodes)
    } catch (browseError) {
      setNodes([])
      setError(browseError instanceof Error ? browseError.message : 'Không thể duyệt OPC UA nodes.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!datasource) return
    const timer = window.setTimeout(() => {
      setLocations([{ label: 'Root' }])
      void loadNodes(datasource)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [datasource, loadNodes])

  const navigateTo = (node: OpcUaBrowseNode) => {
    if (!datasource) return
    setLocations((current) => [...current, { nodeId: node.nodeId, label: node.displayName || node.browseName }])
    void loadNodes(datasource, node.nodeId)
  }

  const navigateToBreadcrumb = (index: number) => {
    if (!datasource) return
    const location = locations[index]
    setLocations((current) => current.slice(0, index + 1))
    void loadNodes(datasource, location.nodeId)
  }

  const currentNodeId = locations.at(-1)?.nodeId

  return (
    <Dialog open={datasource !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Duyệt OPC UA nodes</DialogTitle>
          <DialogDescription>
            {datasource ? `Chọn một Variable từ “${datasource.name}” để tạo tag.` : 'Chọn một Variable để tạo tag.'}
          </DialogDescription>
        </DialogHeader>

        <nav
          aria-label="Đường dẫn OPC UA node"
          className="flex min-h-8 flex-wrap items-center gap-1 rounded-lg bg-muted/60 px-2 py-1"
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
                className="h-6 max-w-44 px-1.5 text-[11px]"
                title={location.label}
              >
                <span className="truncate">{location.label}</span>
              </Button>
            </span>
          ))}
        </nav>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {error}
          </div>
        )}

        <ScrollArea className="min-h-72 flex-1 rounded-lg border">
          {loading ? (
            <div className="flex min-h-72 items-center justify-center gap-2 text-sm text-muted-foreground">
              <RefreshCw size={16} className="animate-spin" /> Đang tải nodes…
            </div>
          ) : nodes.length === 0 ? (
            <div className="flex min-h-72 items-center justify-center text-sm text-muted-foreground">
              {error ? 'Không thể tải danh sách node.' : 'Node này không có node con.'}
            </div>
          ) : (
            <div className="divide-y">
              {nodes.map((node) => {
                const variable = isVariable(node)
                return (
                  <div key={node.nodeId} className="flex items-center gap-3 p-3 hover:bg-muted/40">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      {variable ? <CircleDot size={16} /> : <Folder size={16} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium">{node.displayName || node.browseName}</p>
                        <Badge variant="secondary" className="text-[10px]">
                          {node.nodeClass}
                        </Badge>
                        {(node.dataType || node.dataTypeNodeId) && (
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {node.dataType || node.dataTypeNodeId}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground" title={node.nodeId}>
                        {node.nodeId}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {variable && datasource && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => onSelectVariable(node, datasource)}
                          disabled={!canCreateTag}
                          title={canCreateTag ? 'Tạo tag từ Variable này' : 'Bạn không có quyền tạo tag'}
                          className="h-8 gap-1.5"
                        >
                          <TagIcon size={13} /> Tạo tag
                        </Button>
                      )}
                      {canBrowse(node) && (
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
