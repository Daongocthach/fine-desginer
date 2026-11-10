import { useState } from 'react'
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
  tagName: string
}

/** Value table of a TEXT widget: one line per tag value, shown text and a fallback. Users never write the syntax. */
export function ValueTableEditor({ widget, template, tagName }: ValueTableProps) {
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

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="text-xs font-medium text-foreground">{t('designer.textTemplate.valueTable.title')}</p>
      <p className="text-2xs text-muted-foreground">{t('designer.textTemplate.valueTable.hint')}</p>
      <p className="truncate text-2xs text-muted-foreground">{tagName}</p>
      <div className="flex flex-col gap-1.5">
        {rows.map((row, index) => (
          <div key={index} className="flex items-center gap-1.5">
            <Input
              aria-label={t('designer.textTemplate.valueTable.value')}
              placeholder={t('designer.textTemplate.valueTable.value')}
              value={row.value}
              disabled={documentLocked}
              className="h-7 w-20 text-xs"
              onChange={(event) => update(rows.map((item, i) => (i === index ? { ...item, value: event.target.value } : item)))}
            />
            <Input
              aria-label={t('designer.textTemplate.valueTable.text')}
              placeholder={t('designer.textTemplate.valueTable.text')}
              value={row.text}
              disabled={documentLocked}
              className="h-7 min-w-0 flex-1 text-xs"
              onChange={(event) => update(rows.map((item, i) => (i === index ? { ...item, text: event.target.value } : item)))}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="shrink-0"
              aria-label={t('designer.textTemplate.valueTable.removeRow')}
              disabled={documentLocked}
              onClick={() => update(rows.filter((_, i) => i !== index))}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ))}
      </div>
      <Button type="button" variant="outline" size="sm" className="h-7 self-start text-xs" disabled={documentLocked}
        onClick={() => update([...rows, { value: '', text: '' }])}>
        <Plus className="size-3.5" />
        {t('designer.textTemplate.valueTable.addRow')}
      </Button>
      <div className="flex items-center gap-2">
        <span className="text-2xs text-muted-foreground">{t('designer.textTemplate.valueTable.fallback')}</span>
        <Input
          value={fallback}
          disabled={documentLocked}
          className="h-7 w-24 text-xs"
          onChange={(event) => save(rows, event.target.value)}
        />
      </div>
    </div>
  )
}
