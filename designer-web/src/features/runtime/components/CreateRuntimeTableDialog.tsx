import { useState } from 'react'
import { Plus, Settings2, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { Badge } from '@/common/components/ui/badge'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/common/components/ui/select'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { useCreateRuntimeTable } from '../hooks/useRuntimeAdmin'
import type { SQLiteColumnType } from '../types/runtime.types'
import { isSecretColumn, isValidIdentifier } from '../utils/runtime-database.utils'

const COLUMN_TYPES: SQLiteColumnType[] = ['INTEGER', 'REAL', 'TEXT', 'BLOB', 'NUMERIC']

interface ColumnDraft {
  id: string
  name: string
  type: SQLiteColumnType
  notNull: boolean
  primaryKey: boolean
  defaultValue: string
}

export interface CreateRuntimeTableDialogProps {
  projectId: string
  open: boolean
  onClose: () => void
  onCreated?: (tableName: string) => void
}

function createDefaultColumn(): ColumnDraft {
  return {
    id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: 'id',
    type: 'INTEGER',
    notNull: true,
    primaryKey: true,
    defaultValue: '',
  }
}

function createNewColumn(index: number): ColumnDraft {
  return {
    id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: `column_${index}`,
    type: 'TEXT',
    notNull: false,
    primaryKey: false,
    defaultValue: '',
  }
}

export function CreateRuntimeTableDialog({
  projectId,
  open,
  onClose,
  onCreated,
}: CreateRuntimeTableDialogProps) {
  const { t } = useTranslation()
  const createTable = useCreateRuntimeTable(projectId)

  const [tableName, setTableName] = useState('')
  const [columns, setColumns] = useState<ColumnDraft[]>([createDefaultColumn()])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const resetForm = () => {
    setTableName('')
    setColumns([createDefaultColumn()])
    setErrorMessage(null)
  }

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      resetForm()
      onClose()
    }
  }

  const handleAddColumn = () => {
    if (columns.length >= 64) return
    setColumns((prev) => [...prev, createNewColumn(prev.length + 1)])
  }

  const handleRemoveColumn = (id: string) => {
    if (columns.length <= 1) return
    setColumns((prev) => prev.filter((col) => col.id !== id))
  }

  const handleColumnChange = <K extends keyof ColumnDraft>(id: string, key: K, value: ColumnDraft[K]) => {
    setColumns((prev) =>
      prev.map((col) => (col.id === id ? { ...col, [key]: value } : col)),
    )
  }

  const validate = (): string | null => {
    const trimmedTableName = tableName.trim()
    if (!trimmedTableName) {
      return t('runtime.database.invalidIdentifier')
    }
    if (!isValidIdentifier(trimmedTableName)) {
      return t('runtime.database.invalidIdentifier')
    }
    if (isSecretColumn(trimmedTableName)) {
      return t('runtime.database.secretColumn')
    }
    if (columns.length === 0) {
      return t('runtime.database.noColumns')
    }
    if (columns.length > 64) {
      return t('runtime.database.invalidIdentifier')
    }

    const seenNames = new Set<string>()
    for (const col of columns) {
      const colName = col.name.trim()
      if (!isValidIdentifier(colName)) {
        return `${colName || '(empty)'}: ${t('runtime.database.invalidIdentifier')}`
      }
      if (isSecretColumn(colName)) {
        return `${colName}: ${t('runtime.database.secretColumn')}`
      }
      const lower = colName.toLowerCase()
      if (seenNames.has(lower)) {
        return `${colName}: ${t('runtime.database.duplicateColumn')}`
      }
      seenNames.add(lower)
    }

    return null
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    const error = validate()
    if (error) {
      setErrorMessage(error)
      return
    }

    const finalTableName = tableName.trim()
    const payload = {
      name: finalTableName,
      columns: columns.map((col) => ({
        name: col.name.trim(),
        type: col.type,
        notNull: col.notNull ? true : undefined,
        primaryKey: col.primaryKey ? true : undefined,
        defaultValue: col.defaultValue.trim() ? col.defaultValue.trim() : undefined,
      })),
    }

    createTable.mutate(payload, {
      onSuccess: () => {
        toast.success(t('runtime.database.tableCreated', { name: finalTableName }))
        resetForm()
        onClose()
        onCreated?.(finalTableName)
      },
      onError: (err) => {
        const msg = getErrorMessage(err, t('runtime.database.tableCreateFailed'))
        setErrorMessage(msg)
        toast.error(msg)
      },
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-2xl flex-col gap-4" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t('runtime.database.createTableTitle')}</DialogTitle>
        </DialogHeader>

        <form id="create-table-form" onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="table-name" className="text-xs font-medium text-muted-foreground">
              {t('runtime.database.tableName')} <span className="text-destructive">*</span>
            </Label>
            <Input
              id="table-name"
              value={tableName}
              onChange={(e) => {
                setTableName(e.target.value)
                if (errorMessage) setErrorMessage(null)
              }}
              placeholder={t('runtime.database.tableNamePlaceholder')}
              className="h-8 font-mono text-xs"
              autoFocus
              required
            />
          </div>

          <div className="flex min-h-0 flex-1 flex-col space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold">{t('runtime.database.columns')}</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1 px-2 text-xs"
                onClick={handleAddColumn}
                disabled={columns.length >= 64}
              >
                <Plus className="h-3.5 w-3.5" />
                {t('runtime.database.addColumn')}
              </Button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto rounded-md border border-border p-2">
              <div className="space-y-2">
                {columns.map((col, index) => (
                  <div
                    key={col.id}
                    className="flex flex-wrap items-center gap-2 rounded border border-border/60 bg-muted/20 p-2 text-xs sm:flex-nowrap"
                  >
                    <div className="min-w-[120px] flex-1">
                      <Input
                        value={col.name}
                        onChange={(e) => handleColumnChange(col.id, 'name', e.target.value)}
                        placeholder={t('runtime.database.columnName')}
                        className="h-7 font-mono text-xs"
                        aria-label={`${t('runtime.database.columnName')} ${index + 1}`}
                        required
                      />
                    </div>

                    <div className="w-[110px]">
                      <Select
                        value={col.type}
                        onValueChange={(val: SQLiteColumnType) => handleColumnChange(col.id, 'type', val)}
                      >
                        <SelectTrigger className="h-7 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {COLUMN_TYPES.map((type) => (
                            <SelectItem key={type} value={type} className="text-xs">
                              {type}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {col.primaryKey && (
                      <Badge variant="secondary" className="h-4 px-1 text-3xs font-semibold">
                        PK
                      </Badge>
                    )}
                    {col.notNull && (
                      <Badge variant="outline" className="h-4 px-1 text-3xs font-normal">
                        NOT NULL
                      </Badge>
                    )}

                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          aria-label={`${t('nav.settings')} ${index + 1}`}
                        >
                          <Settings2 className="size-4" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent align="end" className="w-80 space-y-3 p-3">
                        <Label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                          <Checkbox
                            checked={col.primaryKey}
                            onCheckedChange={(checked) => handleColumnChange(col.id, 'primaryKey', Boolean(checked))}
                          />
                          <span>PK</span>
                        </Label>

                        <Label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                          <Checkbox
                            checked={col.notNull}
                            onCheckedChange={(checked) => handleColumnChange(col.id, 'notNull', Boolean(checked))}
                          />
                          <span>NOT NULL</span>
                        </Label>

                        <div className="space-y-1.5">
                          <Label className="text-xs font-medium text-muted-foreground">
                            {t('runtime.database.defaultValue')}
                          </Label>
                          <Input
                            value={col.defaultValue}
                            onChange={(e) => handleColumnChange(col.id, 'defaultValue', e.target.value)}
                            placeholder={t('runtime.database.defaultValue')}
                            disabled={col.type === 'BLOB'}
                            className="h-8 text-xs"
                            aria-label={`${t('runtime.database.defaultValue')} ${index + 1}`}
                          />
                        </div>
                      </PopoverContent>
                    </Popover>

                    <SimpleTooltip content={t('runtime.database.removeColumn')}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => handleRemoveColumn(col.id)}
                        disabled={columns.length <= 1}
                        aria-label={t('runtime.database.removeColumn')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </SimpleTooltip>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {errorMessage && (
            <p role="alert" className="text-xs text-destructive">
              {errorMessage}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={createTable.isPending}>
              {createTable.isPending ? t('runtime.database.creating') : t('runtime.database.createTable')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
