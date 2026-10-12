import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Activity,
  ArrowLeft,
  Check,
  ChevronsUpDown,
  Cpu,
  Database,
  ListPlus,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { EmptyState } from '@/common/components/feedback'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { toast } from '@/common/components/ui/sonner'
import { useCreateTag, useDeleteTag, useProjectTags, useTagValues, useUpdateTag } from '@/features/tags/hooks'
import type { Tag } from '@/features/tags/types'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { useModbusTest, useModbusTestResult } from '../../hooks/useModbus'
import { useModbusStatusView } from '../../hooks/useModbusStatus'
import type { Datasource } from '../../types'
import {
  formatModbusValue,
  modbusApiErrorMessage,
  modbusQualityLabel,
  modbusQualityTone,
} from '../../utils/modbus-messages.utils'
import { isBitArea, modbusConfigOf, modbusEndpointLabel, parseModbusAddress } from '../../utils/modbus.utils'
import type { ModbusArea, ModbusDataType } from '../../constants/modbus.constants'
import { ModbusRegisterReader } from './ModbusRegisterReader'
import { ModbusStatusBadge } from './ModbusStatusBadge'
import { ModbusTestResultView } from './ModbusTestResultView'

export type ModbusManagerTab = 'tags' | 'reader'

type SupportedDataType = 'float' | 'int' | 'boolean' | 'string'

type SortField = 'name' | 'area' | 'offset' | 'dataType' | 'scale' | 'valueOffset' | 'unit' | 'value' | 'quality'

interface InlineDraft {
  name: string
  area: ModbusArea
  offset: string
  dataType: SupportedDataType
  scale: string
  valueOffset: string
  unit: string
}

const DEFAULT_INLINE_DRAFT: InlineDraft = {
  name: '',
  area: 'HR',
  offset: '0',
  dataType: 'float',
  scale: '1',
  valueOffset: '0',
  unit: '',
}

function displayDataType(dataType: string): SupportedDataType {
  const upper = dataType.toUpperCase()
  if (upper === 'FLOAT32' || upper === 'FLOAT' || upper === 'DOUBLE') return 'float'
  if (upper === 'BOOL' || upper === 'BOOLEAN') return 'boolean'
  if (upper === 'STRING') return 'string'
  return 'int'
}

function toApiDataType(type: SupportedDataType): ModbusDataType {
  switch (type) {
    case 'float':
      return 'FLOAT32'
    case 'int':
      return 'INT16'
    case 'boolean':
      return 'BOOL'
    case 'string':
      return 'STRING'
  }
}

function areaBadgeClass(area: string): string {
  switch (area) {
    case 'HR':
      return 'bg-blue-100/90 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
    case 'IR':
      return 'bg-purple-100/90 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300'
    case 'CO':
      return 'bg-amber-100/90 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
    case 'DI':
      return 'bg-emerald-100/90 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
    default:
      return 'bg-muted text-muted-foreground'
  }
}

function typeBadgeClass(type: SupportedDataType): string {
  switch (type) {
    case 'float':
      return 'bg-cyan-100/90 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300'
    case 'int':
      return 'bg-indigo-100/90 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
    case 'boolean':
      return 'bg-emerald-100/90 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
    case 'string':
      return 'bg-amber-100/90 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
  }
}

function toneBadgeClass(tone: 'good' | 'uncertain' | 'bad' | 'none'): string {
  switch (tone) {
    case 'good':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/40'
    case 'uncertain':
      return 'bg-amber-50 text-amber-700 border-amber-200/60 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/40'
    case 'bad':
      return 'bg-rose-50 text-rose-700 border-rose-200/60 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/40'
    case 'none':
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200/60 dark:bg-muted dark:text-muted-foreground dark:border-border'
  }
}

function toneDotClass(tone: 'good' | 'uncertain' | 'bad' | 'none'): string {
  switch (tone) {
    case 'good':
      return 'bg-emerald-500'
    case 'uncertain':
      return 'bg-amber-500'
    case 'bad':
      return 'bg-rose-500'
    case 'none':
    default:
      return 'bg-slate-400 dark:bg-muted-foreground'
  }
}

interface ModbusManagerDialogProps {
  datasource: Datasource | null
  projectId: string
  canEdit: boolean
  initialTab?: ModbusManagerTab
  onClose: () => void
  onConfigure?: (datasource: Datasource) => void
  /** Called after a tag was deleted, e.g. to drop its bindings from the open screen. */
  onTagDeleted?: (tagId: string) => void
}

/** Modbus manager: modern tag table with inline creation and register reader navigation. */
export function ModbusManagerDialog({ datasource, onClose, ...props }: ModbusManagerDialogProps) {
  return (
    <Dialog open={datasource !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[720px] max-h-[92dvh] w-[1100px] max-w-[96vw] flex-col gap-0 overflow-hidden rounded-2xl border border-border/80 bg-background p-0 shadow-2xl"
      >
        {datasource && <ManagerBody key={datasource.id} datasource={datasource} onClose={onClose} {...props} />}
      </DialogContent>
    </Dialog>
  )
}

function ManagerBody({
  datasource,
  projectId,
  canEdit,
  initialTab = 'tags',
  onClose,
  onConfigure,
  onTagDeleted,
}: Omit<ModbusManagerDialogProps, 'datasource'> & { datasource: Datasource }) {
  const { t, i18n } = useTranslation()
  const config = modbusConfigOf(datasource)
  const [view, setView] = useState<ModbusManagerTab>(initialTab)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<Tag | null>(null)
  const [editingTag, setEditingTag] = useState<Tag | null>(null)

  // Sorting state
  const [sortField, setSortField] = useState<SortField | null>(null)
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')

  // Inline row creation state
  const [isAddingRow, setIsAddingRow] = useState(false)
  const [draft, setDraft] = useState<InlineDraft>(DEFAULT_INLINE_DRAFT)
  const nameInputRef = useRef<HTMLInputElement>(null)

  const tagsQuery = useProjectTags(projectId)
  const tags = useMemo(
    () =>
      (tagsQuery.data ?? [])
        .filter((tag) => tag.datasourceId === datasource.id)
        .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
    [datasource.id, tagsQuery.data],
  )
  const tagIds = useMemo(() => tags.map((tag) => tag.id), [tags])
  const values = useTagValues(projectId, { mode: 'live', consumer: 'designer', tagIds, enabled: view === 'tags' })
  const snapshot = values.data
  const connectionError = snapshot?.errors.find((error) => error.datasourceId === datasource.id)?.message

  const test = useModbusTest(projectId)
  const stored = useModbusTestResult(projectId, datasource.id)
  const status = useModbusStatusView(datasource, stored.data, test.isPending)
  const [testOpen, setTestOpen] = useState(false)
  const runTest = () => {
    setTestOpen(true)
    test.mutate({ datasourceId: datasource.id })
  }

  const createTag = useCreateTag()
  const updateTag = useUpdateTag()
  const deleteTag = useDeleteTag()

  const query = search.trim().toLowerCase()
  const filtered = useMemo(() => {
    return query
      ? tags.filter((tag) => tag.name.toLowerCase().includes(query) || tag.address.toLowerCase().includes(query))
      : tags
  }, [tags, query])

  const visible = useMemo(() => {
    if (!sortField) return filtered
    return [...filtered].sort((a, b) => {
      let comp = 0
      const addrA = parseModbusAddress(a.address)
      const addrB = parseModbusAddress(b.address)
      const configA = (a.config as Record<string, unknown> | undefined)?.modbus as Record<string, unknown> | undefined
      const configB = (b.config as Record<string, unknown> | undefined)?.modbus as Record<string, unknown> | undefined

      switch (sortField) {
        case 'name':
          comp = a.name.localeCompare(b.name)
          break
        case 'area':
          comp = (addrA?.area ?? '').localeCompare(addrB?.area ?? '')
          break
        case 'offset':
          comp = (addrA?.offset ?? 0) - (addrB?.offset ?? 0)
          break
        case 'dataType':
          comp = a.dataType.localeCompare(b.dataType)
          break
        case 'scale': {
          const sA = typeof configA?.scale === 'number' ? configA.scale : 1
          const sB = typeof configB?.scale === 'number' ? configB.scale : 1
          comp = sA - sB
          break
        }
        case 'valueOffset': {
          const voA = typeof configA?.valueOffset === 'number' ? configA.valueOffset : 0
          const voB = typeof configB?.valueOffset === 'number' ? configB.valueOffset : 0
          comp = voA - voB
          break
        }
        case 'unit':
          comp = (a.unit ?? '').localeCompare(b.unit ?? '')
          break
        case 'value': {
          const vA = snapshot?.values[a.id]?.value ?? 0
          const vB = snapshot?.values[b.id]?.value ?? 0
          comp = Number(vA) - Number(vB)
          break
        }
        case 'quality': {
          const qA = snapshot?.values[a.id]?.quality ?? ''
          const qB = snapshot?.values[b.id]?.quality ?? ''
          comp = qA.localeCompare(qB)
          break
        }
      }
      return sortDir === 'asc' ? comp : -comp
    })
  }, [filtered, sortField, sortDir, snapshot])

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      if (sortDir === 'asc') {
        setSortDir('desc')
      } else {
        setSortField(null)
        setSortDir('asc')
      }
    } else {
      setSortField(field)
      setSortDir('asc')
    }
  }

  const startAddRow = () => {
    const hrOffsets = tags
      .map((tag) => parseModbusAddress(tag.address))
      .filter((addr): addr is NonNullable<typeof addr> => addr !== null && addr.area === 'HR')
      .map((addr) => addr.offset)
    const nextOffset = hrOffsets.length > 0 ? Math.max(...hrOffsets) + 1 : 0

    setDraft({
      ...DEFAULT_INLINE_DRAFT,
      offset: String(nextOffset),
    })
    setEditingTag(null)
    setIsAddingRow(true)
    setTimeout(() => {
      nameInputRef.current?.focus()
    }, 50)
  }

  const startEditRow = (tag: Tag) => {
    const address = parseModbusAddress(tag.address)
    const modbusConfig = (tag.config as Record<string, unknown> | undefined)?.modbus as
      Record<string, unknown> | undefined
    setDraft({
      name: tag.name,
      area: address?.area ?? 'HR',
      offset: String(address?.offset ?? 0),
      dataType: displayDataType(tag.dataType),
      scale: String(typeof modbusConfig?.scale === 'number' ? modbusConfig.scale : 1),
      valueOffset: String(typeof modbusConfig?.valueOffset === 'number' ? modbusConfig.valueOffset : 0),
      unit: tag.unit ?? '',
    })
    setIsAddingRow(false)
    setEditingTag(tag)
    setTimeout(() => {
      nameInputRef.current?.focus()
    }, 50)
  }

  const handleCancelRow = () => {
    setIsAddingRow(false)
    setEditingTag(null)
    setDraft(DEFAULT_INLINE_DRAFT)
  }

  const handleAreaChange = (nextArea: ModbusArea) => {
    setDraft((current) => {
      let nextDataType = current.dataType
      if (isBitArea(nextArea)) {
        nextDataType = 'boolean'
      } else if (nextDataType === 'boolean') {
        nextDataType = 'float'
      }
      return { ...current, area: nextArea, dataType: nextDataType }
    })
  }

  const handleDataTypeChange = (nextType: SupportedDataType) => {
    setDraft((current) => {
      let nextArea = current.area
      if (nextType === 'boolean') {
        if (!isBitArea(nextArea)) nextArea = 'CO'
      } else if (isBitArea(nextArea)) {
        nextArea = 'HR'
      }
      return { ...current, dataType: nextType, area: nextArea }
    })
  }

  const handleSaveRow = async () => {
    const name = draft.name.trim()
    if (!name) {
      toast.error(t('validation.required', { defaultValue: 'Vui lòng nhập tên biến' }))
      nameInputRef.current?.focus()
      return
    }

    const otherTags = editingTag ? tags.filter((tag) => tag.id !== editingTag.id) : tags
    const duplicateName = otherTags.some((tag) => tag.name.toLowerCase() === name.toLowerCase())
    if (duplicateName) {
      toast.error(t('modbus.tag.duplicateName', { defaultValue: 'Tên biến đã tồn tại trên kết nối này.' }))
      nameInputRef.current?.focus()
      return
    }

    const offsetNum = Number.parseInt(draft.offset, 10)
    if (Number.isNaN(offsetNum) || offsetNum < 0 || offsetNum > 65535) {
      toast.error('Offset phải từ 0 đến 65535')
      return
    }

    // Keep the exact stored type (e.g. INT32, UINT16) and byte order unless the user changed the type.
    const typeUnchanged = editingTag !== null && displayDataType(editingTag.dataType) === draft.dataType
    const apiDataType = typeUnchanged ? editingTag.dataType : toApiDataType(draft.dataType)
    const storedModbus = (editingTag?.config as Record<string, unknown> | undefined)?.modbus as
      Record<string, unknown> | undefined
    const byteOrder = typeUnchanged && typeof storedModbus?.byteOrder === 'string' ? storedModbus.byteOrder : 'ABCD'
    const address = `${draft.area}:${offsetNum}`

    const duplicateAddress = otherTags.some(
      (tag) => tag.address === address && tag.dataType.toUpperCase() === apiDataType.toUpperCase(),
    )
    if (duplicateAddress) {
      toast.error(t('modbus.tag.duplicateAddress', { defaultValue: 'Đã có biến cùng địa chỉ và kiểu.' }))
      return
    }

    const scaleNum = Number(draft.scale)
    if (Number.isNaN(scaleNum) || scaleNum === 0) {
      toast.error(t('modbus.tag.scaleZero', { defaultValue: 'Hệ số nhân không được bằng 0.' }))
      return
    }

    const valueOffsetNum = Number(draft.valueOffset)
    if (Number.isNaN(valueOffsetNum)) {
      toast.error('Giá trị cộng không hợp lệ')
      return
    }

    const metadata = {
      modbus: {
        configVersion: 1,
        byteOrder,
        scale: scaleNum,
        valueOffset: valueOffsetNum,
      },
    }
    const unit = draft.unit.trim()

    try {
      if (editingTag) {
        await updateTag.mutateAsync({
          id: editingTag.id,
          projectId,
          payload: {
            datasourceId: datasource.id,
            externalId: `${address}:${apiDataType}`,
            name,
            address,
            dataType: apiDataType,
            access: 'READ',
            unit: unit || null,
            metadata,
          },
        })
        toast.success(t('modbus.tag.toast.updated'))
        setEditingTag(null)
      } else {
        await createTag.mutateAsync({
          projectId,
          datasourceId: datasource.id,
          externalId: `${address}:${apiDataType}`,
          name,
          address,
          dataType: apiDataType,
          access: 'READ',
          unit: unit || undefined,
          metadata,
        })
        toast.success(t('modbus.tag.toast.created', { defaultValue: 'Đã thêm biến' }))
        setIsAddingRow(false)
      }
      setDraft(DEFAULT_INLINE_DRAFT)
    } catch (error) {
      toast.error(getErrorMessage(error, t('modbus.tag.toast.saveFailed', { defaultValue: 'Không thể lưu biến' })))
    }
  }

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      void handleSaveRow()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      handleCancelRow()
    }
  }

  const handleRowBlur = (event: React.FocusEvent<HTMLTableRowElement>) => {
    if (editingTag || event.currentTarget.contains(event.relatedTarget as Node)) return
    if (!draft.name.trim() && !draft.unit.trim()) {
      setIsAddingRow(false)
      setDraft(DEFAULT_INLINE_DRAFT)
    }
  }

  const confirmDelete = async () => {
    if (!deleting) return
    const id = deleting.id
    try {
      await deleteTag.mutateAsync({ id, projectId })
      onTagDeleted?.(id)
      setSelectedId((current) => (current === id ? null : current))
      setDeleting(null)
      toast.success(t('designer.dataTab.toast.deleted'))
    } catch (error) {
      toast.error(getErrorMessage(error, t('designer.dataTab.toast.deleteFailed')))
    }
  }

  const saving = createTag.isPending || updateTag.isPending

  const renderEditorRow = () => (
    <TableRow
      key="editor-row"
      onBlur={handleRowBlur}
      className="animate-in fade-in-50 border-2 border-primary/20 bg-primary/5 shadow-xs duration-150"
    >
      {/* Tên biến */}
      <TableCell className="px-3 py-2">
        <Input
          ref={nameInputRef}
          aria-label="Tên biến"
          value={draft.name}
          onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
          onKeyDown={handleKeyDown}
          placeholder="Tên biến"
          className="h-8.5 rounded-lg bg-background text-xs font-medium"
          autoFocus
        />
      </TableCell>
      {/* Vùng nhớ */}
      <TableCell className="px-3 py-2">
        <Select value={draft.area} onValueChange={handleAreaChange}>
          <SelectTrigger
            aria-label="Vùng nhớ"
            className="h-8.5 rounded-lg bg-background font-mono text-xs font-semibold"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="HR">HR</SelectItem>
            <SelectItem value="IR">IR</SelectItem>
            <SelectItem value="CO">CO</SelectItem>
            <SelectItem value="DI">DI</SelectItem>
          </SelectContent>
        </Select>
      </TableCell>
      {/* Offset */}
      <TableCell className="px-3 py-2">
        <Input
          type="number"
          min={0}
          max={65535}
          aria-label="Offset"
          value={draft.offset}
          onChange={(e) => setDraft((d) => ({ ...d, offset: e.target.value }))}
          onKeyDown={handleKeyDown}
          placeholder="0"
          className="h-8.5 rounded-lg bg-background font-mono text-xs"
        />
      </TableCell>
      {/* Kiểu dữ liệu */}
      <TableCell className="px-3 py-2">
        <Select value={draft.dataType} onValueChange={handleDataTypeChange}>
          <SelectTrigger aria-label="Kiểu dữ liệu" className="h-8.5 rounded-lg bg-background text-xs font-medium">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="float">float</SelectItem>
            <SelectItem value="int">int</SelectItem>
            <SelectItem value="boolean">boolean</SelectItem>
            <SelectItem value="string">string</SelectItem>
          </SelectContent>
        </Select>
      </TableCell>
      {/* Hệ số nhân */}
      <TableCell className="px-3 py-2">
        <Input
          type="number"
          step="any"
          aria-label="Hệ số nhân"
          value={draft.scale}
          onChange={(e) => setDraft((d) => ({ ...d, scale: e.target.value }))}
          onKeyDown={handleKeyDown}
          placeholder="1"
          className="h-8.5 rounded-lg bg-background font-mono text-xs"
        />
      </TableCell>
      {/* Giá trị cộng */}
      <TableCell className="px-3 py-2">
        <Input
          type="number"
          step="any"
          aria-label="Giá trị cộng"
          value={draft.valueOffset}
          onChange={(e) => setDraft((d) => ({ ...d, valueOffset: e.target.value }))}
          onKeyDown={handleKeyDown}
          placeholder="0"
          className="h-8.5 rounded-lg bg-background font-mono text-xs"
        />
      </TableCell>
      {/* Đơn vị */}
      <TableCell className="px-3 py-2">
        <Input
          aria-label="Đơn vị"
          value={draft.unit}
          onChange={(e) => setDraft((d) => ({ ...d, unit: e.target.value }))}
          onKeyDown={handleKeyDown}
          placeholder="°C, rpm..."
          className="h-8.5 rounded-lg bg-background text-xs"
        />
      </TableCell>
      {/* Giá trị */}
      <TableCell className="px-3 py-2 font-mono text-xs text-muted-foreground">—</TableCell>
      {/* Chất lượng */}
      <TableCell className="px-3 py-2 text-xs text-muted-foreground">—</TableCell>
      {/* Thao tác */}
      <TableCell className="px-3 py-2 text-center">
        <div className="flex items-center justify-center gap-1">
          <Button
            type="button"
            size="icon-xs"
            variant="default"
            onClick={handleSaveRow}
            disabled={saving}
            title="Lưu"
            className="size-7.5 rounded-lg bg-primary text-primary-foreground shadow-2xs hover:bg-primary/90"
          >
            <Check className="size-3.5" />
          </Button>
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            onClick={handleCancelRow}
            disabled={saving}
            title="Hủy"
            className="size-7.5 rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  )

  const renderSortableHeader = (field: SortField, label: string, className?: string) => (
    <TableHead className={cn('px-4 py-3.5', className)}>
      <button
        type="button"
        onClick={() => handleSort(field)}
        className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 hover:text-foreground dark:text-muted-foreground dark:hover:text-foreground transition-colors cursor-pointer select-none"
      >
        <span>{label}</span>
        <ChevronsUpDown
          className={cn(
            'size-3.5 shrink-0 transition-colors',
            sortField === field ? 'text-primary' : 'text-slate-400/80 dark:text-muted-foreground/60',
          )}
        />
      </button>
    </TableHead>
  )

  return (
    <>
      <DialogDescription className="sr-only">{t('modbus.manager.description')}</DialogDescription>

      {/* Header matching design in image */}
      <header className="shrink-0 px-6 pt-5 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-primary border border-primary/20 shadow-xs">
              <Cpu className="size-5.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <DialogTitle
                  className="truncate text-lg font-bold tracking-tight text-foreground"
                  title={datasource.name}
                >
                  {datasource.name}
                </DialogTitle>
                <span className="inline-flex items-center rounded-md border border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-bold tracking-wide text-primary">
                  MODBUS TCP
                </span>
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                <span className="size-2 rounded-full bg-emerald-500 shrink-0 inline-block" />
                <span>
                  {modbusEndpointLabel(datasource)} · {t('modbus.form.unitShort', { unitId: config.unitId })}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <ModbusStatusBadge kind={status.kind} label={status.label} className="px-3.5 py-1.5 text-xs rounded-full" />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={runTest}
              disabled={test.isPending}
              className="gap-1.5 rounded-xl border-border/80 px-3.5 h-8.5 text-xs font-semibold shadow-2xs"
            >
              <Activity className={cn('size-3.5', test.isPending && 'animate-spin')} aria-hidden="true" />
              <span>{t('modbus.manager.test', { defaultValue: 'Kiểm tra' })}</span>
            </Button>
            {canEdit && onConfigure && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onConfigure(datasource)}
                className="gap-1.5 rounded-xl border-border/80 px-3.5 h-8.5 text-xs font-semibold shadow-2xs"
              >
                <Pencil className="size-3.5" aria-hidden="true" />
                <span>{t('modbus.manager.configure', { defaultValue: 'Cấu hình' })}</span>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              aria-label={t('common.close')}
              className="rounded-lg text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {testOpen && (
          <div className="mt-3 space-y-1.5">
            <ModbusTestResultView status={status} config={config} />
            {test.error && (
              <p role="alert" className="text-xs text-destructive">
                {modbusApiErrorMessage(t, test.error, t('modbus.test.failed'))}
              </p>
            )}
          </div>
        )}
      </header>

      {/* Main Content Area */}
      <div className="flex min-h-0 flex-1 flex-col">
        {view === 'reader' ? (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Back Navigation Bar */}
            <div className="flex shrink-0 items-center justify-between border-b border-border/60 bg-muted/30 px-6 py-2.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setView('tags')}
                className="gap-2 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="size-4" />
                <span>{t('common.back', { defaultValue: 'Quay lại danh sách biến' })}</span>
              </Button>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">
                  {t('modbus.manager.tabReader', { defaultValue: 'Đọc thanh ghi' })}
                </span>
                <span>·</span>
                <span className="font-mono">{datasource.name}</span>
              </div>
            </div>

            <div className="min-h-0 flex-1">
              <ModbusRegisterReader
                projectId={projectId}
                datasource={datasource}
                existingTags={tags}
                canEdit={canEdit}
                onCreated={() => setView('tags')}
              />
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Toolbar */}
            <div className="flex shrink-0 items-center justify-between gap-4 px-6 py-2.5">
              <Input
                aria-label={t('modbus.manager.search')}
                placeholder={t('modbus.manager.search')}
                startIcon={<Search className="size-4 text-muted-foreground" />}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="h-10 w-80 max-w-sm rounded-xl text-xs sm:text-sm bg-muted/20 border-border/80"
              />
              {canEdit && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setView('reader')}
                  className="h-10 px-4 rounded-xl gap-1.5 text-xs sm:text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 shadow-xs"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  <span>{t('modbus.manager.addTag', { defaultValue: 'Thêm biến' })}</span>
                </Button>
              )}
            </div>

            {connectionError && (
              <p
                role="alert"
                className="mx-6 mt-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs text-destructive"
              >
                {connectionError}
              </p>
            )}

            {/* Table Area */}
            <div className="min-h-0 flex-1 overflow-auto px-6 pb-6 pt-2">
              {tagsQuery.isLoading ? (
                <p role="status" className="p-8 text-center text-sm text-muted-foreground">
                  {t('modbus.manager.loading')}
                </p>
              ) : tagsQuery.isError ? (
                <div role="alert" className="p-8 text-center text-sm text-destructive">
                  {getErrorMessage(tagsQuery.error, t('modbus.manager.loadError'))}
                  <div className="mt-3">
                    <Button type="button" variant="outline" size="sm" onClick={() => void tagsQuery.refetch()}>
                      {t('common.retry', { defaultValue: 'Retry' })}
                    </Button>
                  </div>
                </div>
              ) : tags.length === 0 && !isAddingRow ? (
                <EmptyState
                  icon={Database}
                  className="my-4 min-h-[260px] p-8 border border-border/60 rounded-2xl"
                  title={t('modbus.manager.emptyTitle')}
                  description={t('modbus.manager.emptyDescription')}
                  action={
                    canEdit && (
                      <div className="mt-4 flex flex-wrap justify-center gap-2">
                        <Button type="button" onClick={startAddRow} className="rounded-xl">
                          <Plus className="mr-1.5 size-4" aria-hidden="true" />
                          {t('modbus.manager.addTag')}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setView('reader')}
                          className="rounded-xl"
                        >
                          <ListPlus className="mr-1.5 size-4" aria-hidden="true" />
                          {t('modbus.manager.readRange')}
                        </Button>
                      </div>
                    )
                  }
                />
              ) : visible.length === 0 && !isAddingRow ? (
                <p className="p-8 text-center text-sm text-muted-foreground">
                  {t('modbus.manager.noMatch', { search })}
                </p>
              ) : (
                <Table className="min-w-[850px]" wrapperClassName="overflow-visible">
                  <TableHeader className="sticky top-0 z-10 border-b border-border/60 bg-muted/40 backdrop-blur-sm">
                    <TableRow className="hover:bg-transparent border-0">
                      {renderSortableHeader('name', t('modbus.columns.name', { defaultValue: 'TÊN BIẾN' }))}
                      {renderSortableHeader('area', t('modbus.columns.area', { defaultValue: 'VÙNG NHỚ' }), 'w-28')}
                      {renderSortableHeader('offset', t('modbus.columns.offset', { defaultValue: 'OFFSET' }), 'w-24')}
                      {renderSortableHeader(
                        'dataType',
                        t('modbus.columns.type', { defaultValue: 'KIỂU DỮ LIỆU' }),
                        'w-32',
                      )}
                      {renderSortableHeader('scale', t('modbus.columns.scale', { defaultValue: 'HỆ SỐ NHÂN' }), 'w-28')}
                      {renderSortableHeader(
                        'valueOffset',
                        t('modbus.columns.valueOffset', { defaultValue: 'GIÁ TRỊ CỘNG' }),
                        'w-28',
                      )}
                      {renderSortableHeader('unit', t('modbus.columns.unit', { defaultValue: 'ĐƠN VỊ' }), 'w-24')}
                      {renderSortableHeader('value', t('modbus.columns.value', { defaultValue: 'GIÁ TRỊ' }), 'w-24')}
                      {renderSortableHeader(
                        'quality',
                        t('modbus.columns.quality', { defaultValue: 'CHẤT LƯỢNG' }),
                        'w-32',
                      )}
                      <TableHead className="w-24 px-3 py-3.5 text-center">
                        <span className="sr-only">{t('modbus.columns.actions', { defaultValue: 'Thao tác' })}</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.map((tag) => {
                      if (editingTag?.id === tag.id) return renderEditorRow()
                      const reading = snapshot?.values[tag.id]
                      const tone = modbusQualityTone(reading?.quality)
                      const address = parseModbusAddress(tag.address)
                      const area = address?.area ?? 'HR'
                      const offset = address?.offset ?? 0
                      const displayType = displayDataType(tag.dataType)
                      const configObj = tag.config as Record<string, unknown> | undefined
                      const modbusConfig = configObj?.modbus as Record<string, unknown> | undefined
                      const scale = typeof modbusConfig?.scale === 'number' ? modbusConfig.scale : 1
                      const valueOffset = typeof modbusConfig?.valueOffset === 'number' ? modbusConfig.valueOffset : 0

                      return (
                        <TableRow
                          key={tag.id}
                          data-state={selectedId === tag.id ? 'selected' : undefined}
                          onClick={() => setSelectedId(tag.id)}
                          className={cn(
                            'cursor-pointer border-b border-border/40 transition-colors hover:bg-muted/40',
                            selectedId === tag.id && 'bg-primary/5',
                          )}
                        >
                          <TableCell className="max-w-[200px] px-4 py-3 font-semibold text-foreground text-xs sm:text-sm">
                            <span className="block truncate" title={tag.name}>
                              {tag.name}
                            </span>
                          </TableCell>
                          <TableCell className="px-4 py-3">
                            <span
                              className={cn(
                                'inline-flex items-center justify-center rounded-md px-2.5 py-0.5 font-bold text-[11px] tracking-wider',
                                areaBadgeClass(area),
                              )}
                            >
                              {area}
                            </span>
                          </TableCell>
                          <TableCell className="px-4 py-3 font-medium text-foreground text-xs sm:text-sm tabular-nums">
                            {offset}
                          </TableCell>
                          <TableCell className="px-4 py-3">
                            <span
                              className={cn(
                                'inline-flex items-center justify-center rounded-md px-2.5 py-0.5 font-medium text-[11px]',
                                typeBadgeClass(displayType),
                              )}
                            >
                              {displayType}
                            </span>
                          </TableCell>
                          <TableCell className="px-4 py-3 font-medium text-foreground text-xs sm:text-sm tabular-nums">
                            {scale}
                          </TableCell>
                          <TableCell className="px-4 py-3 font-medium text-foreground text-xs sm:text-sm tabular-nums">
                            {valueOffset}
                          </TableCell>
                          <TableCell className="px-4 py-3 text-xs sm:text-sm text-muted-foreground">
                            {tag.unit || '—'}
                          </TableCell>
                          <TableCell
                            className={cn(
                              'px-4 py-3 text-xs sm:text-sm tabular-nums font-bold text-foreground',
                              reading?.value === undefined && 'font-normal text-muted-foreground',
                            )}
                          >
                            {formatModbusValue(reading?.value, i18n.language)}
                          </TableCell>
                          <TableCell className="px-4 py-3">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium border',
                                toneBadgeClass(tone),
                              )}
                            >
                              <span className={cn('size-1.5 rounded-full shrink-0', toneDotClass(tone))} />
                              {modbusQualityLabel(t, reading?.quality)}
                            </span>
                          </TableCell>
                          <TableCell className="px-3 py-2 text-center">
                            {canEdit && (
                              <div className="flex items-center justify-center gap-0.5">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  title={t('common.edit')}
                                  aria-label={t('common.edit')}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    startEditRow(tag)
                                  }}
                                  className="size-8 rounded-lg text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                                >
                                  <Pencil className="size-4" aria-hidden="true" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  title={t('common.delete')}
                                  aria-label={t('common.delete')}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setDeleting(tag)
                                  }}
                                  className="size-8 rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                                >
                                  <Trash2 className="size-4" aria-hidden="true" />
                                </Button>
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      )
                    })}

                    {/* Inline Add Row */}
                    {isAddingRow && renderEditorRow()}

                    {/* Full-width Dashed Add Button at the bottom of the table matching image */}
                    {canEdit && !isAddingRow && (
                      <TableRow className="border-0 hover:bg-transparent">
                        <TableCell colSpan={10} className="px-0 pt-3 pb-0">
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={startAddRow}
                            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-primary/30 bg-primary/[0.02] text-xs sm:text-sm font-medium text-primary transition-all hover:border-primary/50 hover:bg-primary/5 hover:text-primary"
                          >
                            <Plus className="size-4" aria-hidden="true" />
                            <span>{t('modbus.manager.addTag', { defaultValue: 'Thêm biến' })}</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
            </div>
          </div>
        )}
      </div>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('designer.dataTab.deleteTag')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('modbus.manager.deleteDescription', { name: deleting?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteTag.isPending}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteTag.isPending}
              onClick={(event) => {
                event.preventDefault()
                void confirmDelete()
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteTag.isPending ? t('common.deleting') : t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
