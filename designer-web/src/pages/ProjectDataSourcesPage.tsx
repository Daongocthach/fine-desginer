import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  Binary,
  Database,
  Edit3,
  Plus,
  PlugZap,
  RefreshCw,
  Search,
  Server,
  Tag as TagIcon,
  Trash2,
  X,
} from 'lucide-react'
import { datasourcesApi } from '../api/datasources.api'
import { gatewaysApi } from '../api/gateways.api'
import { projectsApi } from '../api/projects.api'
import { tagsApi } from '../api/tags.api'
import type { Datasource, DatasourcePayload, Gateway } from '../features/datasources/datasource.types'
import type { OpcUaBrowseNode } from '../features/datasources/datasource.types'
import { OpcUaBrowserDialog } from '../features/datasources/components/OpcUaBrowserDialog'
import type { Tag, TagPayload } from '../features/tags/tag.types'
import { useAuth } from '../features/auth/use-auth'
import DashboardLayout from '../layouts/DashboardLayout'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/sonner'
import { cn } from '@/lib/utils'

type ActiveTab = 'datasources' | 'tags'
type FormMode = 'create' | 'edit'

interface DatasourceForm {
  name: string
  externalId: string
  type: string
  gatewayId: string
  config: string
}

interface TagForm {
  name: string
  externalId: string
  address: string
  dataType: string
  access: string
  unit: string
  datasourceId: string
  metadata: string
}

interface DeleteTarget {
  kind: ActiveTab
  id: string
  label: string
}

const EMPTY_DATASOURCE_FORM: DatasourceForm = {
  name: '',
  externalId: '',
  type: 'MODBUS_TCP',
  gatewayId: '',
  config: '{}',
}

const EMPTY_TAG_FORM: TagForm = {
  name: '',
  externalId: '',
  address: '',
  dataType: 'FLOAT',
  access: 'READ',
  unit: '',
  datasourceId: '',
  metadata: '{}',
}

function parseObjectJson(value: string, label: string) {
  if (!value.trim()) return undefined
  try {
    const parsed: unknown = JSON.parse(value)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error(`${label} phải là một JSON object.`)
    }
    return parsed as Record<string, unknown>
  } catch (error) {
    throw new Error(error instanceof Error ? `${label}: ${error.message}` : `${label} không hợp lệ.`, { cause: error })
  }
}

function formatObjectJson(value?: Record<string, unknown> | null) {
  return JSON.stringify(value ?? {}, null, 2)
}

function formatDate(value?: string) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('vi-VN')
}

function statusVariant(status?: string | null) {
  const normalized = status?.toUpperCase()
  if (normalized === 'ACTIVE' || normalized === 'ONLINE' || normalized === 'CONNECTED') return 'active' as const
  if (normalized === 'WARNING' || normalized === 'CONNECTING') return 'warning' as const
  if (normalized === 'OFFLINE' || normalized === 'ERROR') return 'offline' as const
  return 'secondary' as const
}

function isOpcUaDatasource(type: string) {
  return type.toUpperCase().replace(/[\s-]/g, '_') === 'OPC_UA' || type.toUpperCase() === 'OPCUA'
}

function slugifyExternalId(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

function mapOpcUaDataType(dataType?: string | null) {
  const wellKnownNodeIds: Record<string, string> = {
    'NS=0;I=1': 'BOOLEAN',
    'NS=0;I=2': 'INTEGER',
    'NS=0;I=3': 'INTEGER',
    'NS=0;I=4': 'INTEGER',
    'NS=0;I=5': 'INTEGER',
    'NS=0;I=6': 'INTEGER',
    'NS=0;I=7': 'INTEGER',
    'NS=0;I=8': 'INTEGER',
    'NS=0;I=9': 'INTEGER',
    'NS=0;I=10': 'FLOAT',
    'NS=0;I=11': 'FLOAT',
    'NS=0;I=12': 'STRING',
    'NS=0;I=13': 'DATETIME',
  }
  const normalized = (dataType || '').split('(')[0].trim().toUpperCase()
  if (wellKnownNodeIds[normalized]) return wellKnownNodeIds[normalized]
  if (normalized === 'BOOLEAN') return 'BOOLEAN'
  if (normalized === 'STRING' || normalized === 'BYTESTRING' || normalized === 'LOCALIZEDTEXT') return 'STRING'
  if (normalized === 'DATETIME') return 'DATETIME'
  if (['FLOAT', 'DOUBLE', 'DECIMAL'].includes(normalized)) return 'FLOAT'
  if (/^(U?INT(16|32|64)?|BYTE|SBYTE|INTEGER|UINTEGER)$/.test(normalized)) return 'INTEGER'
  return normalized || 'FLOAT'
}

function mapOpcUaAccess(node: OpcUaBrowseNode) {
  if (node.readable && node.writable) return 'READ_WRITE'
  if (node.writable) return 'WRITE'
  if (node.readable) return 'READ'
  const readable = Boolean((node.accessLevel ?? 0) & 1)
  const writable = Boolean((node.accessLevel ?? 0) & 2)
  if (readable && writable) return 'READ_WRITE'
  if (writable) return 'WRITE'
  return 'READ'
}

function ErrorBanner({ message, onDismiss, onRetry }: { message: string; onDismiss: () => void; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 rounded-xl border border-rose-800/60 bg-rose-950/40 p-3 text-sm text-rose-200"
    >
      <div className="flex items-start gap-2">
        <AlertCircle size={17} className="mt-0.5 shrink-0 text-rose-300" aria-hidden="true" />
        <span>{message}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRetry}
          className="h-7 border-rose-800 text-rose-200 hover:bg-rose-900/40"
        >
          <RefreshCw size={13} />
          Thử lại
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onDismiss}
          aria-label="Đóng thông báo lỗi"
          className="h-7 w-7 text-rose-300 hover:text-white"
        >
          <X size={15} />
        </Button>
      </div>
    </div>
  )
}

export default function ProjectDataSourcesPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const { user } = useAuth()
  const [projectName, setProjectName] = useState('Project')
  const [projectPermission, setProjectPermission] = useState<string | undefined>()
  const [gateways, setGateways] = useState<Gateway[]>([])
  const [datasources, setDatasources] = useState<Datasource[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [activeTab, setActiveTab] = useState<ActiveTab>('datasources')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [datasourceDialog, setDatasourceDialog] = useState<FormMode | null>(null)
  const [tagDialog, setTagDialog] = useState<FormMode | null>(null)
  const [editingDatasource, setEditingDatasource] = useState<Datasource | null>(null)
  const [editingTag, setEditingTag] = useState<Tag | null>(null)
  const [datasourceForm, setDatasourceForm] = useState<DatasourceForm>(EMPTY_DATASOURCE_FORM)
  const [tagForm, setTagForm] = useState<TagForm>(EMPTY_TAG_FORM)
  const [formError, setFormError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const [browsingDatasource, setBrowsingDatasource] = useState<Datasource | null>(null)

  const loadData = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    setError('')
    try {
      const [project, allGateways, allDatasources, allTags] = await Promise.all([
        projectsApi.get(projectId),
        gatewaysApi.list(),
        datasourcesApi.list(),
        tagsApi.list(),
      ])
      const projectGateways = allGateways.filter((gateway) => gateway.projectId === projectId)
      const gatewayIds = new Set(projectGateways.map((gateway) => gateway.id))
      const projectDatasources = allDatasources.filter(
        (datasource) =>
          datasource.projectId === projectId ||
          datasource.gateway?.projectId === projectId ||
          gatewayIds.has(datasource.gatewayId),
      )
      const datasourceIds = new Set(projectDatasources.map((datasource) => datasource.id))
      const projectTags = allTags.filter(
        (tag) =>
          tag.projectId === projectId || tag.datasource?.projectId === projectId || datasourceIds.has(tag.datasourceId),
      )
      setProjectName(project.name)
      setProjectPermission(project.accessPermission)
      setGateways(projectGateways)
      setDatasources(projectDatasources)
      setTags(projectTags)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Không thể tải data sources và tags.')
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 0)
    return () => window.clearTimeout(timer)
  }, [loadData])

  const canManageDatasources = user?.role === 'ADMIN' || projectPermission === 'ADMIN'
  const canManageTags = user?.role === 'ADMIN' || projectPermission === 'ADMIN' || projectPermission === 'EDIT'

  const filteredDatasources = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return datasources
    return datasources.filter((datasource) =>
      `${datasource.name} ${datasource.externalId} ${datasource.type}`.toLowerCase().includes(query),
    )
  }, [datasources, search])

  const filteredTags = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return tags
    return tags.filter((tag) =>
      `${tag.name} ${tag.externalId} ${tag.address} ${tag.dataType}`.toLowerCase().includes(query),
    )
  }, [tags, search])

  const openDatasourceDialog = (datasource?: Datasource) => {
    setFormError('')
    setEditingDatasource(datasource ?? null)
    setDatasourceForm(
      datasource
        ? {
            name: datasource.name,
            externalId: datasource.externalId,
            type: datasource.type,
            gatewayId: datasource.gatewayId,
            config: formatObjectJson(datasource.config),
          }
        : { ...EMPTY_DATASOURCE_FORM, gatewayId: gateways[0]?.id ?? '' },
    )
    setDatasourceDialog(datasource ? 'edit' : 'create')
  }

  const openTagDialog = (tag?: Tag) => {
    setFormError('')
    setEditingTag(tag ?? null)
    setTagForm(
      tag
        ? {
            name: tag.name,
            externalId: tag.externalId,
            address: tag.address,
            dataType: tag.dataType,
            access: tag.access || 'READ',
            unit: tag.unit || '',
            datasourceId: tag.datasourceId,
            metadata: formatObjectJson(tag.metadata ?? tag.config),
          }
        : { ...EMPTY_TAG_FORM, datasourceId: datasources[0]?.id ?? '' },
    )
    setTagDialog(tag ? 'edit' : 'create')
  }

  const createTagFromOpcUaNode = (node: OpcUaBrowseNode, datasource: Datasource) => {
    const displayName = node.displayName || node.browseName || 'OPC UA tag'
    const fallbackId = `opcua-${node.nodeId}`
    setFormError('')
    setEditingTag(null)
    setTagForm({
      ...EMPTY_TAG_FORM,
      name: displayName,
      externalId: slugifyExternalId(displayName) || slugifyExternalId(fallbackId),
      address: node.nodeId,
      dataType: mapOpcUaDataType(node.dataType || node.dataTypeNodeId),
      access: mapOpcUaAccess(node),
      datasourceId: datasource.id,
      metadata: formatObjectJson({
        opcUa: {
          browseName: node.browseName,
          nodeClass: node.nodeClass,
          ...(node.dataTypeNodeId ? { dataTypeNodeId: node.dataTypeNodeId } : {}),
          ...(node.dataType ? { dataType: node.dataType } : {}),
          ...(node.accessLevel !== null && node.accessLevel !== undefined ? { accessLevel: node.accessLevel } : {}),
        },
      }),
    })
    setBrowsingDatasource(null)
    setTagDialog('create')
  }

  const handleSaveDatasource = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!projectId) return
    setFormError('')
    if (!datasourceForm.name.trim() || !datasourceForm.externalId.trim() || !datasourceForm.gatewayId) {
      setFormError('Vui lòng nhập tên, external ID và chọn gateway.')
      return
    }
    try {
      const config = parseObjectJson(datasourceForm.config, 'Config')
      const payload: DatasourcePayload = {
        projectId,
        gatewayId: datasourceForm.gatewayId,
        externalId: datasourceForm.externalId.trim(),
        name: datasourceForm.name.trim(),
        type: datasourceForm.type.trim() || 'MODBUS_TCP',
        ...(config ? { config } : {}),
      }
      setSaving(true)
      if (editingDatasource) {
        const updatePayload = {
          gatewayId: payload.gatewayId,
          externalId: payload.externalId,
          name: payload.name,
          type: payload.type,
          ...(payload.config ? { config: payload.config } : {}),
        }
        const saved = await datasourcesApi.update(editingDatasource.id, updatePayload)
        setDatasources((current) => current.map((item) => (item.id === saved.id ? saved : item)))
        toast.success(`Đã cập nhật data source "${saved.name}".`)
      } else {
        const saved = await datasourcesApi.create(payload)
        setDatasources((current) => [...current, saved])
        toast.success(`Đã tạo data source "${saved.name}".`)
      }
      setDatasourceDialog(null)
    } catch (saveError) {
      setFormError(saveError instanceof Error ? saveError.message : 'Không thể lưu data source.')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveTag = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!projectId) return
    setFormError('')
    if (!tagForm.name.trim() || !tagForm.externalId.trim() || !tagForm.address.trim() || !tagForm.datasourceId) {
      setFormError('Vui lòng nhập tên, external ID, address và chọn datasource.')
      return
    }
    try {
      const metadata = parseObjectJson(tagForm.metadata, 'Metadata')
      const payload: TagPayload = {
        projectId,
        datasourceId: tagForm.datasourceId,
        externalId: tagForm.externalId.trim(),
        name: tagForm.name.trim(),
        address: tagForm.address.trim(),
        dataType: tagForm.dataType.trim() || 'FLOAT',
        access: tagForm.access.trim() || 'READ',
        ...(tagForm.unit.trim() ? { unit: tagForm.unit.trim() } : {}),
        ...(metadata ? { metadata } : {}),
      }
      setSaving(true)
      if (editingTag) {
        const updatePayload = {
          datasourceId: payload.datasourceId,
          externalId: payload.externalId,
          name: payload.name,
          address: payload.address,
          dataType: payload.dataType,
          access: payload.access,
          ...(payload.unit ? { unit: payload.unit } : {}),
          ...(payload.metadata ? { metadata: payload.metadata } : {}),
        }
        const saved = await tagsApi.update(editingTag.id, updatePayload)
        setTags((current) => current.map((item) => (item.id === saved.id ? saved : item)))
        toast.success(`Đã cập nhật tag "${saved.name}".`)
      } else {
        const saved = await tagsApi.create(payload)
        setTags((current) => [...current, saved])
        toast.success(`Đã tạo tag "${saved.name}".`)
      }
      setTagDialog(null)
    } catch (saveError) {
      setFormError(saveError instanceof Error ? saveError.message : 'Không thể lưu tag.')
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    try {
      if (deleteTarget.kind === 'datasources') {
        await datasourcesApi.remove(deleteTarget.id)
        setDatasources((current) => current.filter((item) => item.id !== deleteTarget.id))
        setTags((current) => current.filter((item) => item.datasourceId !== deleteTarget.id))
      } else {
        await tagsApi.remove(deleteTarget.id)
        setTags((current) => current.filter((item) => item.id !== deleteTarget.id))
      }
      toast.success(`Đã xóa ${deleteTarget.kind === 'datasources' ? 'data source' : 'tag'} "${deleteTarget.label}".`)
    } catch (deleteError) {
      toast.error(deleteError instanceof Error ? deleteError.message : 'Không thể xóa dữ liệu.')
    } finally {
      setDeleteTarget(null)
    }
  }

  const handleTestConnection = async (datasource: Datasource) => {
    try {
      const result = await datasourcesApi.testConnection(datasource.id)
      if (result.connected) toast.success(result.message)
      else toast.warning(result.message)
    } catch (testError) {
      toast.error(testError instanceof Error ? testError.message : 'Không thể kiểm tra kết nối.')
    }
  }

  return (
    <DashboardLayout
      title="Data Sources & Tags"
      eyebrow={`${projectName} > Data Sources & Tags`}
      contentClassName="min-h-full overflow-y-auto p-3.5 sm:p-5"
      action={
        <Link
          to={projectId ? `/projects/${projectId}` : '/projects'}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/70 px-3.5 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-700/80 hover:text-white"
        >
          <ArrowLeft size={16} />
          Về project
        </Link>
      }
    >
      <div className="space-y-4">
        {error && <ErrorBanner message={error} onDismiss={() => setError('')} onRetry={() => void loadData()} />}

        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800/80 dark:bg-[#0b1324] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-[#070d18]">
            <button
              type="button"
              onClick={() => setActiveTab('datasources')}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition',
                activeTab === 'datasources'
                  ? 'bg-primary !text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white',
              )}
            >
              <Database size={15} />
              Data sources
              <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-700 dark:bg-white/10 dark:text-white">
                {datasources.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('tags')}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition',
                activeTab === 'tags'
                  ? 'bg-primary !text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white',
              )}
            >
              <TagIcon size={15} />
              Tags
              <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-700 dark:bg-white/10 dark:text-white">
                {tags.length}
              </span>
            </button>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-[220px]">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={activeTab === 'datasources' ? 'Tìm data source…' : 'Tìm tag…'}
                aria-label="Tìm kiếm"
                className="h-9 border-slate-200 bg-white pl-9 text-xs text-slate-900 dark:border-slate-800 dark:bg-[#070d18] dark:text-slate-100"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadData()}
              disabled={loading}
              className="h-9 gap-1.5"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              Làm mới
            </Button>
            {activeTab === 'datasources' ? (
              <Button
                type="button"
                size="sm"
                onClick={() => openDatasourceDialog()}
                disabled={!canManageDatasources || gateways.length === 0}
                className="h-9 gap-1.5"
              >
                <Plus size={14} />
                Thêm datasource
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={() => openTagDialog()}
                disabled={!canManageTags || datasources.length === 0}
                className="h-9 gap-1.5"
              >
                <Plus size={14} />
                Thêm tag
              </Button>
            )}
          </div>
        </div>

        {activeTab === 'datasources' && gateways.length === 0 && !loading && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-700/40 dark:bg-amber-950/20 dark:text-amber-200">
            <Server size={16} className="mt-0.5 shrink-0" />
            <span>Project chưa có gateway. Hãy tạo gateway trước khi thêm data source.</span>
          </div>
        )}
        {activeTab === 'tags' && datasources.length === 0 && !loading && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-700/40 dark:bg-amber-950/20 dark:text-amber-200">
            <Database size={16} className="mt-0.5 shrink-0" />
            <span>Project chưa có data source. Hãy tạo data source trước khi thêm tag.</span>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800/80 dark:bg-[#0b1324]">
          {loading ? (
            <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
              <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-blue-500" />
              Đang tải dữ liệu…
            </div>
          ) : activeTab === 'datasources' ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data source</TableHead>
                  <TableHead>External ID</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Gateway</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Cập nhật</TableHead>
                  <TableHead className="text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredDatasources.map((datasource) => {
                  const gateway = gateways.find((item) => item.id === datasource.gatewayId)
                  return (
                    <TableRow key={datasource.id}>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-blue-500/20 bg-blue-500/10 text-blue-600 dark:text-blue-300">
                            <Database size={15} />
                          </span>
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-slate-100">{datasource.name}</p>
                            <p className="text-[11px] text-slate-500">{datasource.id}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                        {datasource.externalId}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="font-mono text-[10px]">
                          {datasource.type}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="text-slate-800 dark:text-slate-300">
                          {gateway?.name || datasource.gateway?.name || '—'}
                        </span>
                        <span className="block text-[11px] text-slate-500">{gateway?.baseUrl || 'Gateway'}</span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(datasource.status)}>{datasource.status || 'ACTIVE'}</Badge>
                      </TableCell>
                      <TableCell className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatDate(datasource.updatedAt)}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => void handleTestConnection(datasource)}
                            aria-label={`Kiểm tra kết nối ${datasource.name}`}
                            className="h-8 w-8 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:text-emerald-400 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300"
                          >
                            <PlugZap size={14} />
                          </Button>
                          {isOpcUaDatasource(datasource.type) && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => setBrowsingDatasource(datasource)}
                              aria-label={`Duyệt OPC UA nodes của ${datasource.name}`}
                              className="h-8 w-8 text-blue-600 hover:bg-blue-50 hover:text-blue-700 dark:text-blue-400 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
                            >
                              <Binary size={14} />
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => openDatasourceDialog(datasource)}
                            disabled={!canManageDatasources}
                            aria-label={`Sửa ${datasource.name}`}
                            className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                          >
                            <Edit3 size={14} />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() =>
                              setDeleteTarget({ kind: 'datasources', id: datasource.id, label: datasource.name })
                            }
                            disabled={!canManageDatasources}
                            aria-label={`Xóa ${datasource.name}`}
                            className="h-8 w-8 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                          >
                            <Trash2 size={14} />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
                {filteredDatasources.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="h-48 text-center text-sm text-slate-500">
                      {search ? 'Không tìm thấy data source phù hợp.' : 'Chưa có data source nào trong project.'}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tag</TableHead>
                  <TableHead>Address</TableHead>
                  <TableHead>Data type</TableHead>
                  <TableHead>Access / Unit</TableHead>
                  <TableHead>Datasource</TableHead>
                  <TableHead>Cập nhật</TableHead>
                  <TableHead className="text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTags.map((tag) => {
                  const datasource = datasources.find((item) => item.id === tag.datasourceId)
                  return (
                    <TableRow key={tag.id}>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-violet-500/20 bg-violet-500/10 text-violet-600 dark:text-violet-300">
                            <TagIcon size={15} />
                          </span>
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-slate-100">{tag.name}</p>
                            <p className="font-mono text-[11px] text-slate-500">{tag.externalId}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                        {tag.address}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="font-mono text-[10px]">
                          {tag.dataType}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-slate-800 dark:text-slate-300">{tag.access || 'READ'}</span>
                        <span className="block text-[11px] text-slate-500">{tag.unit || 'No unit'}</span>
                      </TableCell>
                      <TableCell className="text-slate-800 dark:text-slate-300">
                        {datasource?.name || tag.datasource?.name || '—'}
                      </TableCell>
                      <TableCell className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatDate(tag.updatedAt)}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => openTagDialog(tag)}
                            disabled={!canManageTags}
                            aria-label={`Sửa ${tag.name}`}
                            className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                          >
                            <Edit3 size={14} />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteTarget({ kind: 'tags', id: tag.id, label: tag.name })}
                            disabled={!canManageTags}
                            aria-label={`Xóa ${tag.name}`}
                            className="h-8 w-8 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                          >
                            <Trash2 size={14} />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
                {filteredTags.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="h-48 text-center text-sm text-slate-500">
                      {search ? 'Không tìm thấy tag phù hợp.' : 'Chưa có tag nào trong project.'}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      <Dialog open={datasourceDialog !== null} onOpenChange={(open) => !open && setDatasourceDialog(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingDatasource ? 'Sửa data source' : 'Thêm data source'}</DialogTitle>
            <DialogDescription>Data source là nguồn dữ liệu thuộc một gateway của project.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveDatasource} className="space-y-4">
            {formError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800 dark:border-rose-700/50 dark:bg-rose-950/30 dark:text-rose-300"
              >
                {formError}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                <span>Tên *</span>
                <Input
                  value={datasourceForm.name}
                  onChange={(event) => setDatasourceForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="PLC Line 1"
                  autoFocus
                />
              </label>
              <label className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                <span>External ID *</span>
                <Input
                  value={datasourceForm.externalId}
                  onChange={(event) => setDatasourceForm((current) => ({ ...current, externalId: event.target.value }))}
                  placeholder="plc-line-1"
                />
              </label>
              <label className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                <span>Type *</span>
                <Input
                  value={datasourceForm.type}
                  onChange={(event) => setDatasourceForm((current) => ({ ...current, type: event.target.value }))}
                  placeholder="MODBUS_TCP"
                />
              </label>
              <label className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                <span>Gateway *</span>
                <Select
                  value={datasourceForm.gatewayId || 'none'}
                  onValueChange={(value) =>
                    setDatasourceForm((current) => ({ ...current, gatewayId: value === 'none' ? '' : value }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Chọn gateway" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Chọn gateway</SelectItem>
                    {gateways.map((gateway) => (
                      <SelectItem key={gateway.id} value={gateway.id}>
                        {gateway.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            </div>
            <label className="block space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              <span>Config JSON</span>
              <Textarea
                value={datasourceForm.config}
                onChange={(event) => setDatasourceForm((current) => ({ ...current, config: event.target.value }))}
                rows={5}
                spellCheck={false}
                className="font-mono text-[11px]"
                placeholder="{}"
              />
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDatasourceDialog(null)}>
                Hủy
              </Button>
              <Button type="submit" disabled={saving || !canManageDatasources}>
                {saving ? 'Đang lưu…' : 'Lưu data source'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={tagDialog !== null} onOpenChange={(open) => !open && setTagDialog(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingTag ? 'Sửa tag' : 'Thêm tag'}</DialogTitle>
            <DialogDescription>
              Tag định nghĩa địa chỉ và kiểu dữ liệu để widget có thể binding sau này.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveTag} className="space-y-4">
            {formError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800 dark:border-rose-700/50 dark:bg-rose-950/30 dark:text-rose-300"
              >
                {formError}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                <span>Tên *</span>
                <Input
                  value={tagForm.name}
                  onChange={(event) => setTagForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="Line speed"
                  autoFocus
                />
              </label>
              <label className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                <span>External ID *</span>
                <Input
                  value={tagForm.externalId}
                  onChange={(event) => setTagForm((current) => ({ ...current, externalId: event.target.value }))}
                  placeholder="line-speed"
                />
              </label>
              <label className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 sm:col-span-2">
                <span>Datasource *</span>
                <Select
                  value={tagForm.datasourceId || 'none'}
                  onValueChange={(value) =>
                    setTagForm((current) => ({ ...current, datasourceId: value === 'none' ? '' : value }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Chọn datasource" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Chọn datasource</SelectItem>
                    {datasources.map((datasource) => (
                      <SelectItem key={datasource.id} value={datasource.id}>
                        {datasource.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 sm:col-span-2">
                <span>Address *</span>
                <Input
                  value={tagForm.address}
                  onChange={(event) => setTagForm((current) => ({ ...current, address: event.target.value }))}
                  placeholder="holding:40001"
                />
              </label>
              <label className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                <span>Data type *</span>
                <Input
                  value={tagForm.dataType}
                  onChange={(event) => setTagForm((current) => ({ ...current, dataType: event.target.value }))}
                  placeholder="FLOAT"
                />
              </label>
              <label className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                <span>Access</span>
                <Select
                  value={tagForm.access || 'READ'}
                  onValueChange={(value) => setTagForm((current) => ({ ...current, access: value }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="READ">READ</SelectItem>
                    <SelectItem value="WRITE">WRITE</SelectItem>
                    <SelectItem value="READ_WRITE">READ_WRITE</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <label className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                <span>Unit</span>
                <Input
                  value={tagForm.unit}
                  onChange={(event) => setTagForm((current) => ({ ...current, unit: event.target.value }))}
                  placeholder="rpm"
                />
              </label>
            </div>
            <label className="block space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              <span>Metadata JSON</span>
              <Textarea
                value={tagForm.metadata}
                onChange={(event) => setTagForm((current) => ({ ...current, metadata: event.target.value }))}
                rows={4}
                spellCheck={false}
                className="font-mono text-[11px]"
                placeholder="{}"
              />
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTagDialog(null)}>
                Hủy
              </Button>
              <Button type="submit" disabled={saving || !canManageTags}>
                {saving ? 'Đang lưu…' : 'Lưu tag'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <OpcUaBrowserDialog
        datasource={browsingDatasource}
        canCreateTag={canManageTags}
        onClose={() => setBrowsingDatasource(null)}
        onSelectVariable={createTagFromOpcUaNode}
      />

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xác nhận xóa</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn có chắc muốn xóa "{deleteTarget?.label}"? Hành động này không thể hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleConfirmDelete()} className="bg-rose-600 hover:bg-rose-500">
              Xóa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  )
}
