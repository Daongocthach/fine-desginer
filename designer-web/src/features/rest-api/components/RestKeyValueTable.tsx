import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Input } from '@/common/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { createRestRow, removeRestRow, updateRestRow } from '../utils/rest-api-row.utils'
import type { RestRow } from '../types/rest-api.types'

/** Editable key/value lines (Params and Headers). Each line can be switched off without deleting it. */
export function RestKeyValueTable({
  rows,
  onChange,
  disabled = false,
}: {
  rows: readonly RestRow[]
  onChange: (rows: RestRow[]) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="space-y-2">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-12">{t('restApi.enabledLabel')}</TableHead>
            <TableHead>{t('restApi.keyLabel')}</TableHead>
            <TableHead>{t('restApi.valueLabel')}</TableHead>
            <TableHead className="w-12" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell>
                <Checkbox
                  checked={row.enabled}
                  disabled={disabled}
                  aria-label={t('restApi.enabledLabel')}
                  onCheckedChange={(checked) => onChange(updateRestRow(rows, row.id, { enabled: checked === true }))}
                />
              </TableCell>
              <TableCell>
                <Input
                  value={row.key}
                  disabled={disabled}
                  placeholder={t('restApi.keyPlaceholder')}
                  aria-label={t('restApi.keyLabel')}
                  className="font-mono"
                  onChange={(event) => onChange(updateRestRow(rows, row.id, { key: event.target.value }))}
                />
              </TableCell>
              <TableCell>
                <Input
                  value={row.value}
                  disabled={disabled}
                  placeholder={t('restApi.valuePlaceholder')}
                  aria-label={t('restApi.valueLabel')}
                  className="font-mono"
                  onChange={(event) => onChange(updateRestRow(rows, row.id, { value: event.target.value }))}
                />
              </TableCell>
              <TableCell>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={disabled}
                  aria-label={t('restApi.removeRow')}
                  onClick={() => onChange(removeRestRow(rows, row.id))}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={disabled}
        onClick={() => onChange([...rows, createRestRow()])}
        className="gap-1.5"
      >
        <Plus className="size-4" aria-hidden="true" />
        {t('restApi.addRow')}
      </Button>
    </div>
  )
}
