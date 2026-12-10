import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import type { DesignerWidget, TextTemplateConfig } from '@/features/widgets/types'
import { parseValueMapSource, buildValueMapSource, type ValueMapRow } from '@/features/widgets/utils/text-template/text-template.value-map.utils'
import { useDesignerActions, useDesignerStore } from '../../stores/designer.store'

interface ValueTableProps {
  widget: DesignerWidget
  template: TextTemplateConfig
  /** The table's tag is not in the project (deleted or not linked yet). */
  tagMissing?: boolean
  /** Action shown at the right of the title, e.g. back to free text. */
  action?: ReactNode
}

/** Value table of a TEXT widget: one line per tag value, shown text and a fallback. Users never write the syntax. */
export function ValueTableEditor({ widget, template, tagMissing = false, action }: ValueTableProps) {
  const { t } = useTranslation()
  const actions = useDesignerActions()
  const documentLocked = useDesignerStore((state) => state.documentLocked)
  const parsed = parseValueMapSource(template.source)
  const [rows, setRows] = useState<ValueMapRow[]>(parsed?.rows ?? [])
  if (!parsed) return null
  const fallback = parsed.fallback

  const save = (nextRows: ValueMapRow[], nextFallback: string) => {
    const source = buildValueMapSource(parsed.alias, nextRows, nextFallback)
    actions.updateWidgetConfig(
      widget.id!,
      { textTemplate: { ...template, source } },
      { historyGroup: `config:${widget.id}:valueTable` },
    )
  }
  const update = (nextRows: ValueMapRow[]) => {
    setRows(nextRows)
    save(nextRows, fallback)
  }

  const changeRow = (index: number, patch: Partial<ValueMapRow>) =>
    update(rows.map((item, i) => (i === index ? { ...item, ...patch } : item)))

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex h-6 items-center justify-between gap-2">
        <span className="text-2xs text-muted-foreground select-none">{t('designer.textTemplate.valueTable.title')}</span>
        {action}
      </div>
      {tagMissing && <p className="text-2xs text-warning">{t('designer.textTemplate.valueTable.noTag')}</p>}

      {rows.length === 0 ? (
        <p className="text-2xs text-muted-foreground">{t('designer.textTemplate.valueTable.hint')}</p>
      ) : (
        <>
          <div className="flex items-center gap-1.5 px-0.5 text-3xs text-muted-foreground">
            <span className="w-20 shrink-0">{t('designer.textTemplate.valueTable.value')}</span>
            <span className="flex-1">{t('designer.textTemplate.valueTable.text')}</span>
            <span className="w-7 shrink-0" aria-hidden="true" />
          </div>
          {rows.map((row, index) => (
            <div key={index} className="group/row flex items-center gap-1.5">
              <Input
                aria-label={t('designer.textTemplate.valueTable.value')}
                value={row.value}
                disabled={documentLocked}
                className="h-7 w-20 shrink-0 text-xs"
                onChange={(event) => changeRow(index, { value: event.target.value })}
              />
              <Input
                aria-label={t('designer.textTemplate.valueTable.text')}
                value={row.text}
                disabled={documentLocked}
                className="h-7 min-w-0 flex-1 text-xs"
                onChange={(event) => changeRow(index, { text: event.target.value })}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="shrink-0 text-muted-foreground opacity-50 hover:text-destructive group-hover/row:opacity-100"
                aria-label={t('designer.textTemplate.valueTable.removeRow')}
                disabled={documentLocked}
                onClick={() => update(rows.filter((_, i) => i !== index))}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ))}
        </>
      )}

      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="h-6 self-start gap-1 px-1.5 text-2xs font-normal text-primary hover:bg-primary/5 hover:text-primary"
        disabled={documentLocked}
        onClick={() => update([...rows, { value: '', text: '' }])}
      >
        <Plus className="size-3" />
        {t('designer.textTemplate.valueTable.addRow')}
      </Button>

      <div className="flex items-center gap-1.5 border-t border-border/50 pt-1.5">
        <span className="w-20 shrink-0 px-0.5 text-2xs text-muted-foreground">
          {t('designer.textTemplate.valueTable.fallback')}
        </span>
        <Input
          aria-label={t('designer.textTemplate.valueTable.fallback')}
          value={fallback}
          disabled={documentLocked}
          className="h-7 min-w-0 flex-1 text-xs"
          onChange={(event) => save(rows, event.target.value)}
        />
        <span className="w-7 shrink-0" aria-hidden="true" />
      </div>
    </div>
  )
}
