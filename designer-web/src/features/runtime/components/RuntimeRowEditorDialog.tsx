import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { Textarea } from '@/common/components/ui/textarea'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { useInsertRuntimeRow, useUpdateRuntimeRow } from '../hooks/useRuntimeAdmin'
import type { RuntimeColumnSchema } from '../types/runtime.types'
import { isSecretColumn } from '../utils/runtime-database.utils'

export interface RuntimeRowEditorDialogProps {
  projectId: string
  tableName: string
  schema: RuntimeColumnSchema[]
  initialRow?: unknown[]
  rowId?: number | null
  open: boolean
  onClose: () => void
}

interface FieldState {
  value: string
  isNull: boolean
}

function parseInitialValue(val: unknown): FieldState {
  if (val === null || val === undefined) {
    return { value: '', isNull: true }
  }
  if (typeof val === 'object') {
    return { value: JSON.stringify(val), isNull: false }
  }
  return { value: String(val), isNull: false }
}

function castFieldValue(
  type: string,
  state: FieldState,
  isAutoPk: boolean,
): string | number | boolean | null | undefined {
  if (state.isNull) return null
  const trimmed = state.value.trim()
  if (isAutoPk && trimmed === '') return undefined

  const upperType = type.toUpperCase()
  if (upperType === 'INTEGER') {
    if (trimmed === '') return null
    const num = parseInt(trimmed, 10)
    return isNaN(num) ? trimmed : num
  }
  if (upperType === 'REAL' || upperType === 'NUMERIC') {
    if (trimmed === '') return null
    const num = parseFloat(trimmed)
    return isNaN(num) ? trimmed : num
  }
  return state.value
}

export function RuntimeRowEditorDialog({
  projectId,
  tableName,
  schema,
  initialRow,
  rowId,
  open,
  onClose,
}: RuntimeRowEditorDialogProps) {
  const { t } = useTranslation()
  const insertRow = useInsertRuntimeRow(projectId, tableName)
  const updateRow = useUpdateRuntimeRow(projectId, tableName)

  const isEdit = rowId !== null && rowId !== undefined

  // Filter out secret columns
  const visibleColumns = useMemo(() => schema.filter((col) => !isSecretColumn(col.name)), [schema])

  const initialFieldStates = useMemo(() => {
    const states: Record<string, FieldState> = {}
    visibleColumns.forEach((col, idx) => {
      if (isEdit && initialRow && initialRow[idx] !== undefined) {
        states[col.name] = parseInitialValue(initialRow[idx])
      } else {
        // Create mode
        // Columns with a DEFAULT start empty and are omitted so SQLite applies the default
        // (defaultValue is SQL text such as 'abc' or CURRENT_TIMESTAMP, not a value).
        if (col.defaultValue !== null && col.defaultValue !== undefined) {
          states[col.name] = { value: '', isNull: false }
        } else if (col.notNull) {
          states[col.name] = { value: '', isNull: false }
        } else {
          states[col.name] = { value: '', isNull: true }
        }
      }
    })
    return states
  }, [initialRow, isEdit, visibleColumns])

  const [fieldStates, setFieldStates] = useState<Record<string, FieldState>>(initialFieldStates)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      setErrorMessage(null)
      onClose()
    }
  }

  const handleValueChange = (colName: string, val: string) => {
    setFieldStates((prev) => ({
      ...prev,
      [colName]: { value: val, isNull: false },
    }))
  }

  const handleNullToggle = (colName: string, isNull: boolean) => {
    setFieldStates((prev) => ({
      ...prev,
      [colName]: {
        value: isNull ? '' : (prev[colName]?.value ?? ''),
        isNull,
      },
    }))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (isEdit && rowId !== null && rowId !== undefined) {
      // Collect only changed fields
      const changedValues: Record<string, string | number | boolean | null> = {}
      let hasChanges = false

      for (const col of visibleColumns) {
        if (col.type.toUpperCase() === 'BLOB') continue // BLOB is read-only

        const current = fieldStates[col.name] ?? { value: '', isNull: true }
        const initial = initialFieldStates[col.name] ?? { value: '', isNull: true }

        const isChanged = current.isNull !== initial.isNull || current.value !== initial.value
        if (isChanged) {
          hasChanges = true
          const casted = castFieldValue(col.type, current, false)
          if (casted !== undefined) {
            changedValues[col.name] = casted
          }
        }
      }

      if (!hasChanges) {
        onClose()
        return
      }

      updateRow.mutate(
        { rowId, payload: { values: changedValues } },
        {
          onSuccess: () => {
            toast.success(t('runtime.database.rowUpdated'))
            onClose()
          },
          onError: (err) => {
            const msg = getErrorMessage(err, t('runtime.database.rowUpdateFailed'))
            setErrorMessage(msg)
            toast.error(msg)
          },
        },
      )
    } else {
      // Insert mode
      const values: Record<string, string | number | boolean | null> = {}
      for (const col of visibleColumns) {
        if (col.type.toUpperCase() === 'BLOB') continue // BLOB is read-only

        const current = fieldStates[col.name] ?? { value: '', isNull: true }
        const isAutoPk = col.primaryKey && col.type.toUpperCase() === 'INTEGER'
        const usesDefault = col.defaultValue !== null && !current.isNull && current.value.trim() === ''
        if (usesDefault) continue
        const casted = castFieldValue(col.type, current, isAutoPk)
        if (casted !== undefined) {
          values[col.name] = casted
        }
      }

      insertRow.mutate(
        { values },
        {
          onSuccess: () => {
            toast.success(t('runtime.database.rowInserted'))
            onClose()
          },
          onError: (err) => {
            const msg = getErrorMessage(err, t('runtime.database.rowInsertFailed'))
            setErrorMessage(msg)
            toast.error(msg)
          },
        },
      )
    }
  }

  const isPending = insertRow.isPending || updateRow.isPending

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-lg flex-col gap-4" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{isEdit ? t('runtime.database.editRow') : t('runtime.database.addRow')}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col gap-4">
          <p className="text-xs text-muted-foreground">
            {tableName}
            {isEdit && rowId !== null ? ` (rowid: ${rowId})` : ''}
          </p>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            {visibleColumns.map((col) => {
              const state = fieldStates[col.name] ?? { value: '', isNull: true }
              const isBlob = col.type.toUpperCase() === 'BLOB'
              const isAutoPk = !isEdit && col.primaryKey && col.type.toUpperCase() === 'INTEGER'
              const isMultiline =
                col.type.toUpperCase() === 'TEXT' && (state.value.length > 50 || state.value.includes('\n'))

              return (
                <div
                  key={col.name}
                  className="space-y-1.5 rounded-md border border-border/60 bg-muted/20 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-medium text-foreground">{col.name}</span>
                      <Badge variant="outline" className="h-4 px-1 text-3xs font-normal">
                        {col.type}
                      </Badge>
                      {col.primaryKey && (
                        <Badge variant="secondary" className="h-4 px-1 text-3xs font-semibold">
                          PK
                        </Badge>
                      )}
                      {col.notNull && <span className="text-2xs text-destructive font-medium">*</span>}
                    </div>

                    {!col.notNull && !isBlob && (
                      <Label className="flex items-center gap-1 text-2xs text-muted-foreground cursor-pointer select-none">
                        <Checkbox
                          checked={state.isNull}
                          onCheckedChange={(checked) => handleNullToggle(col.name, Boolean(checked))}
                        />
                        <span>{t('runtime.database.setNull')}</span>
                      </Label>
                    )}
                  </div>

                  {isBlob ? (
                    <div className="rounded border border-dashed border-border/80 bg-muted/40 p-2 text-2xs text-muted-foreground italic">
                      {t('runtime.database.blobReadOnly')}
                    </div>
                  ) : isMultiline ? (
                    <Textarea
                      value={state.isNull ? '' : state.value}
                      onChange={(e) => handleValueChange(col.name, e.target.value)}
                      disabled={state.isNull}
                      placeholder={
                        isAutoPk
                          ? t('runtime.database.autoGenerated')
                          : !isEdit && col.defaultValue !== null
                            ? `DEFAULT ${col.defaultValue}`
                            : ''
                      }
                      className="min-h-[60px] text-xs font-mono"
                    />
                  ) : (
                    <Input
                      type={
                        col.type.toUpperCase() === 'INTEGER' ||
                        col.type.toUpperCase() === 'REAL' ||
                        col.type.toUpperCase() === 'NUMERIC'
                          ? 'number'
                          : 'text'
                      }
                      step={col.type.toUpperCase() === 'INTEGER' ? '1' : 'any'}
                      value={state.isNull ? '' : state.value}
                      onChange={(e) => handleValueChange(col.name, e.target.value)}
                      disabled={state.isNull}
                      placeholder={
                        isAutoPk
                          ? t('runtime.database.autoGenerated')
                          : !isEdit && col.defaultValue !== null
                            ? `DEFAULT ${col.defaultValue}`
                            : ''
                      }
                      className="h-8 text-xs font-mono"
                    />
                  )}
                </div>
              )
            })}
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
            <Button type="submit" disabled={isPending}>
              {isPending
                ? t('runtime.database.saving')
                : isEdit
                  ? t('runtime.database.edit')
                  : t('runtime.database.addRow')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
