import { useTranslation } from 'react-i18next'
import { AlignCenter, AlignLeft, AlignRight, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { NumberInput } from '@/common/components/ui/number-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import {
  TABLE_MAX_RULES,
  TABLE_RULE_OPERATORS,
  TAG_TABLE_COLUMN_FILLS,
  columnFill,
  columnRules,
  columnStyleKey,
  tableCellDefaults,
  tableCellOverrides,
  tableColumnAlign,
  tableColumnWidth,
  tagTableModel,
  withColumnAlign,
  withColumnFill,
  withColumnRules,
  withColumnWidth,
  withTableCellStyle,
  type TableColumnRef,
  type TableRuleOperator,
  type TableValueRule,
  type TagTableAlign,
  type TagTableColumnFill,
} from '@/features/widgets/utils/tag-table.utils'
import { InspectorSection } from '../InspectorSection'
import { TypographySection } from './FigmaDesignSections'
import { ColorControl, SegmentedControl, ToggleControl } from './InspectorControls'

const ALIGN_ICONS = { left: AlignLeft, center: AlignCenter, right: AlignRight } as const

/** "Align the whole column" strip: one click aligns the header and every cell of the column. */
export function ColumnAlignStrip({
  value,
  onChange,
  hideLabel = false,
}: {
  value: TagTableAlign
  onChange: (align: TagTableAlign) => void
  hideLabel?: boolean
}) {
  const { t } = useTranslation()
  return (
    <SegmentedControl
      label={t('designer.tableCell.columnAlign')}
      hideLabel={hideLabel}
      value={value}
      options={(['left', 'center', 'right'] as const).map((align) => {
        const Icon = ALIGN_ICONS[align]
        return {
          value: align,
          label: t(`designer.tableCell.alignColumn.${align}`),
          icon: <Icon size={13} aria-hidden="true" />,
        }
      })}
      onChange={onChange}
    />
  )
}

interface TableColumnSectionsProps {
  widget: DesignerWidget
  column: TableColumnRef
  /** Column name shown in the section titles. */
  name: string
  /**
   * Which blocks to render, so they can sit in the matching main group of the
   * Design tab: `layout` (alignment, width, fill) or `style` (text, background, rules).
   */
  part: 'layout' | 'style'
  onChange: (patch: WidgetPatch, historyGroup: string) => void
}

/**
 * Settings of a whole column, shown when its header (or a tag list column
 * template) is selected: alignment, width, the text style every body cell
 * starts from, and value rules that color cells by their value.
 */
export function TableColumnSections({ widget, column, name, part, onChange }: TableColumnSectionsProps) {
  const { t } = useTranslation()
  const config = widget.config
  const styleKey = columnStyleKey(column)
  const group = (part: string) => `column:${widget.id}:${styleKey}:${part}`
  const align = tableColumnAlign(config, column, t)
  const width = tableColumnWidth(config, column, t)
  const overrides = tableCellOverrides(config, styleKey)
  const rules = columnRules(config, column)
  const handColumn =
    column.mode === 'cells' ? tagTableModel(config, t).columns.find((item) => item.id === column.columnId) : undefined
  const handColumns = column.mode === 'cells' ? tagTableModel(config, t).columns : []

  const setStyle = (patch: WidgetConfig) =>
    onChange(
      { config: { ...config, cellStyles: withTableCellStyle(config, styleKey, patch) } },
      group(`style:${Object.keys(patch).sort().join(',')}`),
    )
  const setRules = (next: TableValueRule[], part: string) =>
    onChange({ config: { ...config, columnRules: withColumnRules(config, column, next) } }, group(`rules:${part}`))
  const updateRule = (index: number, patch: Partial<TableValueRule>, part: string) =>
    setRules(
      rules.map((rule, current) => {
        if (current !== index) return rule
        const next: TableValueRule = { ...rule, ...patch }
        if (!next.color) delete next.color
        if (!next.background) delete next.background
        if (!next.bold) delete next.bold
        return next
      }),
      `${index}:${part}`,
    )

  if (part === 'layout') {
    return (
      <InspectorSection id="design.tableColumn" title={t('designer.tableCell.columnSection', { column: name })}>
        <ColumnAlignStrip
          value={align}
          onChange={(next) => onChange({ config: withColumnAlign(config, column, next, t) }, group('align'))}
        />
        <NumberInput
          label={t('designer.properties.tagTable.columnWidth')}
          placeholder={t('designer.inspector.fields.auto')}
          value={width ?? ''}
          min={0}
          max={2000}
          unit="px"
          className="h-8 text-xs"
          onValueChange={(next) =>
            onChange(
              { config: withColumnWidth(config, column, next && next >= 16 ? next : undefined, t) },
              group('width'),
            )
          }
        />
        {handColumn && (
          <Select
            value={columnFill(handColumn, handColumns)}
            onValueChange={(fill) =>
              onChange({ config: withColumnFill(config, handColumn.id, fill as TagTableColumnFill, t) }, group('fill'))
            }
          >
            <SelectTrigger label={t('designer.properties.tagTable.columnFill')} className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TAG_TABLE_COLUMN_FILLS.map((fill) => (
                <SelectItem key={fill} value={fill}>
                  {t(`designer.properties.tagTable.fill.${fill}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </InspectorSection>
    )
  }

  return (
    <>
      <TypographySection
        id="design.tableColumnText"
        title={t('designer.tableCell.columnText')}
        config={overrides}
        fallback={tableCellDefaults(config, false, align)}
        hideAlign
        onConfigChange={setStyle}
      />

      <InspectorSection id="design.tableColumnFill" title={t('designer.tableCell.columnFillSection')}>
        <ColorControl
          alpha
          label={t('designer.tableCell.columnBackground')}
          value={typeof overrides.background === 'string' ? overrides.background : undefined}
          fallback="transparent"
          onChange={(background) => setStyle({ background })}
          onClear={() => setStyle({ background: undefined })}
        />
      </InspectorSection>

      <InspectorSection
        id="design.tableColumnRules"
        title={t('designer.tableCell.rules')}
        meta={rules.length > 0 ? <span className="text-3xs text-muted-foreground">{rules.length}</span> : undefined}
      >
        {rules.map((rule, index) => (
          <div key={index} className="space-y-2 rounded-lg border border-border bg-muted/20 p-2">
            <div className="flex items-end gap-1">
              <Select value={rule.op} onValueChange={(op) => updateRule(index, { op: op as TableRuleOperator }, 'op')}>
                <SelectTrigger
                  label={t('designer.tableCell.ruleWhen')}
                  containerClassName="w-24 shrink-0"
                  className="h-8 text-xs"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TABLE_RULE_OPERATORS.map((op) => (
                    <SelectItem key={op} value={op}>
                      {t(`designer.tableCell.ruleOps.${op}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                label={t('designer.tableCell.ruleValue')}
                placeholder={t('designer.tableCell.ruleValuePlaceholder')}
                value={rule.value}
                onChange={(event) => updateRule(index, { value: event.target.value }, 'value')}
                containerClassName="min-w-0 flex-1"
                className="h-8 text-xs"
              />
              <SimpleTooltip content={t('designer.tableCell.removeRule', { index: index + 1 })}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="mb-1 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  onClick={() =>
                    setRules(
                      rules.filter((_, current) => current !== index),
                      `${index}:remove`,
                    )
                  }
                  aria-label={t('designer.tableCell.removeRule', { index: index + 1 })}
                >
                  <Trash2 size={12} />
                </Button>
              </SimpleTooltip>
            </div>
            <ColorControl
              alpha
              label={t('designer.tableCell.ruleColor')}
              value={rule.color}
              fallback="#0F172A"
              onChange={(color) => updateRule(index, { color }, 'color')}
              onClear={() => updateRule(index, { color: undefined }, 'color')}
            />
            <ColorControl
              alpha
              label={t('designer.tableCell.ruleBackground')}
              value={rule.background}
              fallback="transparent"
              onChange={(background) => updateRule(index, { background }, 'background')}
              onClear={() => updateRule(index, { background: undefined }, 'background')}
            />
            <ToggleControl
              label={t('designer.tableCell.ruleBold')}
              value={rule.bold === true}
              onChange={(bold) => updateRule(index, { bold }, 'bold')}
            />
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 w-full gap-1 text-2xs"
          disabled={rules.length >= TABLE_MAX_RULES}
          onClick={() => setRules([...rules, { op: 'eq', value: '', color: '#DC2626' }], `${rules.length}:add`)}
        >
          <Plus size={12} aria-hidden="true" /> {t('designer.tableCell.addRule')}
        </Button>
      </InspectorSection>
    </>
  )
}
