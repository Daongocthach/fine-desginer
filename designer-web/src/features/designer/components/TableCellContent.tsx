import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link2, Unlink, X } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useProjectTags } from '@/features/tags/hooks'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import { bindCell, cellBinding, cellFormat, setCellFormat, unbindCell } from '@/features/widgets/utils/tag-table.utils'
import type { DesignerTag, DesignerWidget, WidgetBinding } from '@/features/widgets/types'
import { TagPicker } from './TagPicker'

const NO_TAGS: DesignerTag[] = []

interface TableCellContentProps {
  widget: DesignerWidget
  projectId?: string
  rowId: string
  columnId: string
  /** Label of the cell (column name) used for the field labels. */
  label: string
  text: string
  onTextChange: (text: string) => void
  onBindingsChange: (bindings: WidgetBinding[]) => void
}

/**
 * Content of one body cell of a hand-made table: static text, or a tag shown
 * live with an optional `{value}` format. Used by the cell inspector and by the
 * row list of the table inspector, so both edit the same data the same way.
 */
export function TableCellContent({
  widget,
  projectId,
  rowId,
  columnId,
  label,
  text,
  onTextChange,
  onBindingsChange,
}: TableCellContentProps) {
  const { t } = useTranslation()
  const tagsQuery = useProjectTags(projectId)
  const allTags = tagsQuery.data ?? NO_TAGS
  const tags = useMemo(() => allTags.filter((tag) => tagBelongsToProject(tag, projectId)), [allTags, projectId])
  const bindings = widget.bindings ?? []
  const binding = cellBinding(bindings, rowId, columnId)
  const [picking, setPicking] = useState(false)

  if (binding?.tagId || picking) {
    const tag = binding?.tagId ? tags.find((item) => item.id === binding.tagId) : undefined
    return (
      <div className="space-y-1.5 rounded-md bg-muted/40 p-1.5">
        <div className="flex items-end gap-1">
          <TagPicker
            projectId={projectId}
            tags={tags}
            value={binding?.tagId}
            label={t('designer.properties.tagTable.cellTag', { column: label })}
            className="min-w-0 flex-1"
            onChange={(tagId) => {
              setPicking(false)
              onBindingsChange(bindCell(bindings, widget.id, rowId, columnId, tagId))
            }}
          />
          <SimpleTooltip
            content={binding ? t('designer.properties.tagTable.unbindTag', { column: label }) : t('common.cancel')}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="mb-1"
              onClick={() => {
                setPicking(false)
                if (binding) onBindingsChange(unbindCell(bindings, rowId, columnId))
              }}
              aria-label={binding ? t('designer.properties.tagTable.unbindTag', { column: label }) : t('common.cancel')}
            >
              {binding ? <Unlink size={12} /> : <X size={12} />}
            </Button>
          </SimpleTooltip>
        </div>
        {binding && (
          <Input
            key={`${rowId}:${columnId}:${cellFormat(binding)}`}
            label={t('designer.properties.tagTable.format')}
            hint={tag?.unit ? t('designer.properties.tagTable.formatHintUnit', { unit: tag.unit }) : undefined}
            placeholder={t('designer.properties.tagTable.formatPlaceholder')}
            defaultValue={cellFormat(binding)}
            onBlur={(event) => onBindingsChange(setCellFormat(bindings, rowId, columnId, event.target.value))}
            className="h-8 text-xs"
          />
        )}
        {binding && (
          <Input
            enableSymbols
            label={t('designer.properties.tagTable.placeholderText')}
            value={text}
            onChange={(event) => onTextChange(event.target.value)}
            className="h-8 text-xs"
          />
        )}
      </div>
    )
  }
  return (
    <div className="flex items-end gap-1">
      <Input
        enableSymbols
        label={label}
        value={text}
        onChange={(event) => onTextChange(event.target.value)}
        containerClassName="min-w-0 flex-1"
        className="h-8 text-xs"
      />
      <SimpleTooltip content={t('designer.properties.tagTable.bindTag', { column: label })}>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="mb-1"
          onClick={() => setPicking(true)}
          aria-label={t('designer.properties.tagTable.bindTag', { column: label })}
        >
          <Link2 size={12} />
        </Button>
      </SimpleTooltip>
    </div>
  )
}
