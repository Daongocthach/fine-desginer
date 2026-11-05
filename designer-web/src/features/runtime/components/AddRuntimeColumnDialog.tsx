import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { useAddRuntimeColumn } from '../hooks/useRuntimeAdmin'
import type { SQLiteColumnType } from '../types/runtime.types'
import { isSecretColumn, isValidIdentifier } from '../utils/runtime-database.utils'

const COLUMN_TYPES: SQLiteColumnType[] = ['INTEGER', 'REAL', 'TEXT', 'BLOB', 'NUMERIC']

export interface AddRuntimeColumnDialogProps {
  projectId: string
  tableName: string
  open: boolean
  onClose: () => void
}

export function AddRuntimeColumnDialog({
  projectId,
  tableName,
  open,
  onClose,
}: AddRuntimeColumnDialogProps) {
  const { t } = useTranslation()
  const addColumn = useAddRuntimeColumn(projectId, tableName)

  const [name, setName] = useState('')
  const [type, setType] = useState<SQLiteColumnType>('TEXT')
  const [notNull, setNotNull] = useState(false)
  const [defaultValue, setDefaultValue] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const resetForm = () => {
    setName('')
    setType('TEXT')
    setNotNull(false)
    setDefaultValue('')
    setErrorMessage(null)
  }

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      resetForm()
      onClose()
    }
  }

  const validate = (): string | null => {
    const trimmed = name.trim()
    if (!trimmed || !isValidIdentifier(trimmed)) {
      return t('runtime.database.invalidIdentifier')
    }
    if (isSecretColumn(trimmed)) {
      return t('runtime.database.secretColumn')
    }
    if (notNull && !defaultValue.trim()) {
      return t('runtime.database.notNullRequiresDefault')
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

    const trimmedName = name.trim()
    const payload = {
      name: trimmedName,
      type,
      notNull: notNull ? true : undefined,
      defaultValue: defaultValue.trim() ? defaultValue.trim() : undefined,
    }

    addColumn.mutate(payload, {
      onSuccess: () => {
        toast.success(t('runtime.database.columnAdded', { name: trimmedName }))
        resetForm()
        onClose()
      },
      onError: (err) => {
        const msg = getErrorMessage(err, t('runtime.database.columnAddFailed'))
        setErrorMessage(msg)
        toast.error(msg)
      },
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('runtime.database.addColumnTitle', { table: tableName })}</DialogTitle>
          <DialogDescription>{t('runtime.database.addColumnDescription')}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="col-name" className="text-xs font-medium">
              {t('runtime.database.columnName')} <span className="text-destructive">*</span>
            </Label>
            <Input
              id="col-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                if (errorMessage) setErrorMessage(null)
              }}
              placeholder="e.g. status"
              className="h-8 font-mono text-xs"
              autoFocus
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium">{t('runtime.database.columnType')}</Label>
            <Select value={type} onValueChange={(val: SQLiteColumnType) => setType(val)}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COLUMN_TYPES.map((tVal) => (
                  <SelectItem key={tVal} value={tVal} className="text-xs">
                    {tVal}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="col-not-null"
              checked={notNull}
              onCheckedChange={(checked) => setNotNull(Boolean(checked))}
            />
            <Label htmlFor="col-not-null" className="text-xs font-medium cursor-pointer">
              {t('runtime.database.notNull')}
            </Label>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="col-default" className="text-xs font-medium">
              {t('runtime.database.defaultValue')} {notNull && <span className="text-destructive">*</span>}
            </Label>
            <Input
              id="col-default"
              value={defaultValue}
              onChange={(e) => {
                setDefaultValue(e.target.value)
                if (errorMessage) setErrorMessage(null)
              }}
              disabled={type === 'BLOB'}
              placeholder={notNull ? t('runtime.database.notNullRequiresDefault') : ''}
              className="h-8 text-xs"
              required={notNull}
            />
          </div>

          {errorMessage && (
            <p role="alert" className="text-xs text-destructive">
              {errorMessage}
            </p>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" size="sm" onClick={() => handleOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" size="sm" disabled={addColumn.isPending} className="ml-2">
              {addColumn.isPending ? t('runtime.database.creating') : t('runtime.database.addColumn')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
