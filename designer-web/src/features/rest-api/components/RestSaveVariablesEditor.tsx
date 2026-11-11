import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { REST_SAVE_ROWS_MAX } from '../constants/rest-api.constants'
import type { RestSaveRow } from '../types/rest-api.types'
import { createSaveRow } from '../utils/rest-api-auth.utils'
import { RestVariableSelect } from './RestVariableSelect'

/** "Lưu vào biến": JSON path of the response → internal variable, one line each. */
export function RestSaveVariablesEditor({
  projectId,
  rows,
  disabled,
  onChange,
}: {
  projectId: string
  rows: readonly RestSaveRow[]
  disabled: boolean
  onChange: (rows: RestSaveRow[]) => void
}) {
  const { t } = useTranslation()
  const full = rows.length >= REST_SAVE_ROWS_MAX
  const patch = (id: string, change: Partial<Omit<RestSaveRow, 'id'>>) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, ...change } : row)))

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">{t('restApi.saveToVariables.hint')}</p>
      {rows.length > 0 && (
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 px-0.5 text-2xs font-medium text-muted-foreground">
          <span>{t('restApi.saveToVariables.pathLabel')}</span>
          <span>{t('restApi.saveToVariables.variableLabel')}</span>
          <span className="w-7" />
        </div>
      )}
      {rows.map((row) => (
        <div key={row.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
          <Input
            value={row.path}
            disabled={disabled}
            placeholder={t('restApi.saveToVariables.pathPlaceholder')}
            aria-label={t('restApi.saveToVariables.pathLabel')}
            className="h-8 font-mono text-xs"
            onChange={(event) => patch(row.id, { path: event.target.value })}
          />
          <RestVariableSelect
            projectId={projectId}
            value={row.variable}
            disabled={disabled}
            placeholder={t('restApi.saveToVariables.variablePlaceholder')}
            ariaLabel={t('restApi.saveToVariables.variableLabel')}
            onChange={(name) => patch(row.id, { variable: name })}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={disabled}
            aria-label={t('restApi.removeRow')}
            className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            onClick={() => onChange(rows.filter((item) => item.id !== row.id))}
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={disabled || full}
        onClick={() => onChange([...rows, createSaveRow()])}
        className="h-8 w-full gap-1.5 border border-dashed border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
      >
        <Plus className="size-4" aria-hidden="true" />
        {t('restApi.addRow')}
      </Button>
    </div>
  )
}
