import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Input } from '@/common/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { createRestRow, removeRestRow, updateRestRow } from '../utils/rest-api-row.utils'
import type { RestRow } from '../types/rest-api.types'

/** Borderless cell input: the row itself reads as the field until it is focused. */
const INLINE_INPUT_CLASS =
  'h-8 border-transparent bg-transparent font-mono text-xs shadow-none hover:border-transparent hover:bg-field focus-visible:bg-field'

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
        <TableHeader className="bg-muted/40">
          <TableRow>
            <TableHead className="h-8 w-11 px-3">{t('restApi.enabledLabel')}</TableHead>
            <TableHead className="h-8 px-2">{t('restApi.keyLabel')}</TableHead>
            <TableHead className="h-8 px-2">{t('restApi.valueLabel')}</TableHead>
            <TableHead className="h-8 w-11 px-2" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell className="px-3 py-1.5">
                <Checkbox
                  checked={row.enabled}
                  disabled={disabled}
                  aria-label={t('restApi.enabledLabel')}
                  onCheckedChange={(checked) => onChange(updateRestRow(rows, row.id, { enabled: checked === true }))}
                />
              </TableCell>
              <TableCell className="px-2 py-1.5">
                <Input
                  value={row.key}
                  disabled={disabled}
                  placeholder={t('restApi.keyPlaceholder')}
                  aria-label={t('restApi.keyLabel')}
                  className={INLINE_INPUT_CLASS}
                  onChange={(event) => onChange(updateRestRow(rows, row.id, { key: event.target.value }))}
                />
              </TableCell>
              <TableCell className="px-2 py-1.5">
                <Input
                  value={row.value}
                  disabled={disabled}
                  placeholder={t('restApi.valuePlaceholder')}
                  aria-label={t('restApi.valueLabel')}
                  className={INLINE_INPUT_CLASS}
                  onChange={(event) => onChange(updateRestRow(rows, row.id, { value: event.target.value }))}
                />
              </TableCell>
              <TableCell className="px-2 py-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={disabled}
                  aria-label={t('restApi.removeRow')}
                  onClick={() => onChange(removeRestRow(rows, row.id))}
                  className="text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100"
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
        className="h-8 w-full gap-1.5 border border-dashed border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
      >
        <Plus className="size-4" aria-hidden="true" />
        {t('restApi.addRow')}
      </Button>
    </div>
  )
}
