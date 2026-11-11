import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { useProjectDatasources } from '@/features/datasources/hooks'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import {
  HTTP_TABLE_COLUMN_KINDS,
  type HttpTableColumnKind,
  HTTP_TABLE_PAGE_SIZES,
  HTTP_TABLE_REFRESH_OPTIONS,
  httpTableSettings,
  type HttpTableColumn,
} from '@/features/widgets/utils/http-table.utils'
import { InspectorHint, NumberControl, SelectControl, ToggleControl, TextControl } from './InspectorControls'
import { AdvancedStyleSection } from './widget-design/AdvancedStyleSection'
import { AdvancedGeometryFields, Section } from './widget-design/DesignFields'
import { GeometrySection } from './widget-design/GeometrySection'

const NO_DATASOURCE = '__none__'

export interface HttpTableDesignProps {
  widget: DesignerWidget
  projectId: string
  onConfigChange: (patch: WidgetConfig) => void
  widgets: DesignerWidget[]
  onChange: (patch: WidgetPatch) => void
}

/**
 * Inspector of an HTTP_TABLE: the HTTP_API datasource it reads, its columns (header and value path),
 * and the display options. The datasource itself is created in the REST API / datasources page.
 */
export function HttpTableDesign({ widget, projectId, onConfigChange, widgets, onChange }: HttpTableDesignProps) {
  const { t } = useTranslation()
  const settings = httpTableSettings(widget.config)
  const datasources = useProjectDatasources(projectId).data ?? []
  const httpDatasources = datasources.filter((item) => item.type === 'HTTP_API')
  const selected = httpDatasources.find((item) => item.name === settings.datasource)

  const options = [
    { value: NO_DATASOURCE, label: t('designer.httpTable.noDatasource') },
    ...httpDatasources.map((item) => ({ value: item.name, label: item.name })),
    ...(settings.datasource && !selected
      ? [
          {
            value: settings.datasource,
            label: t('designer.httpTable.missingDatasource', { name: settings.datasource }),
          },
        ]
      : []),
  ]

  // The inspector edits every stored column, including ones still without a path (the widget skips those).
  const columns = rawColumns(widget.config.httpColumns)
  const setColumns = (next: HttpTableColumn[]) => onConfigChange({ httpColumns: next })
  const updateColumn = (index: number, patch: Partial<HttpTableColumn>) =>
    setColumns(columns.map((column, position) => (position === index ? { ...column, ...patch } : column)))
  const removeColumn = (index: number) => setColumns(columns.filter((_, position) => position !== index))
  const addColumn = () => setColumns([...columns, { title: '', path: '' }])

  return (
    <>
      <Section flat id="httpTableSource" title={t('designer.httpTable.sections.source')}>
        <SelectControl
          label={t('designer.httpTable.datasource')}
          value={settings.datasource || NO_DATASOURCE}
          options={options}
          onChange={(value) => onConfigChange({ httpDatasource: value === NO_DATASOURCE ? '' : value })}
        />
        {httpDatasources.length === 0 && <InspectorHint>{t('designer.httpTable.noHttpApis')}</InspectorHint>}
      </Section>

      <Section flat id="httpTableColumns" title={t('designer.httpTable.sections.columns')}>
        {columns.length === 0 ? (
          <InspectorHint>{t('designer.httpTable.noColumnsHint')}</InspectorHint>
        ) : (
          <ul className="space-y-1.5">
            {columns.map((column, index) => (
              <ColumnRow
                key={index}
                column={column}
                onChange={(patch) => updateColumn(index, patch)}
                onRemove={() => removeColumn(index)}
              />
            ))}
          </ul>
        )}
        <Button type="button" variant="outline" size="sm" className="w-full" onClick={addColumn}>
          <Plus size={13} /> {t('designer.httpTable.addColumn')}
        </Button>
      </Section>

      <Section flat id="httpTableDisplay" title={t('designer.httpTable.sections.display')}>
        <TextControl
          enableSymbols
          label={t('designer.properties.title')}
          value={typeof widget.config.title === 'string' ? widget.config.title : ''}
          commitOnBlur
          onChange={(title) => onConfigChange({ title })}
        />
        <ToggleControl
          label={t('designer.httpTable.showHeader')}
          value={settings.showHeader}
          onChange={(httpShowHeader) => onConfigChange({ httpShowHeader })}
        />
        <TextControl
          label={t('designer.httpTable.subtitle')}
          value={settings.subtitle}
          commitOnBlur
          onChange={(httpSubtitle) => onConfigChange({ httpSubtitle })}
        />
        <NumberControl
          label={t('designer.httpTable.fontSize')}
          value={settings.fontSize}
          min={8}
          max={96}
          unit="px"
          onChange={(fontSize) => onConfigChange({ fontSize })}
        />
        <NumberControl
          label={t('designer.httpTable.headerInsetRight')}
          value={settings.headerInsetRight}
          min={0}
          max={2000}
          unit="px"
          onChange={(httpHeaderInsetRight) => onConfigChange({ httpHeaderInsetRight })}
        />
        <SelectControl
          label={t('designer.httpTable.pageSize')}
          value={String(settings.pageSize)}
          options={HTTP_TABLE_PAGE_SIZES.map((size) => ({
            value: String(size),
            label: t('designer.httpTable.rowsPerPage', { count: size }),
          }))}
          onChange={(value) => onConfigChange({ httpPageSize: Number(value) })}
        />
        <SelectControl
          label={t('designer.httpTable.refresh')}
          value={String(settings.refreshMs)}
          options={HTTP_TABLE_REFRESH_OPTIONS.map((ms) => ({ value: String(ms), label: refreshLabel(ms, t) }))}
          onChange={(value) => onConfigChange({ httpRefreshMs: Number(value) })}
        />
        <ToggleControl
          label={t('designer.httpTable.showSearch')}
          value={settings.showSearch}
          onChange={(httpShowSearch) => onConfigChange({ httpShowSearch })}
        />
      </Section>

      <GeometrySection ratioLock widget={widget} widgets={widgets} onChange={onChange} />

      <AdvancedStyleSection
        widget={widget}
        onChange={onChange}
        onConfigChange={onConfigChange}
        fill={{ unsetColor: '#ffffff' }}
        radius={{ fallback: 0 }}
      >
        <NumberControl
          label={t('designer.httpTable.rowHeight')}
          value={typeof widget.config.rowHeight === 'number' ? widget.config.rowHeight : 28}
          min={20}
          max={80}
          unit="px"
          onChange={(rowHeight) => onConfigChange({ rowHeight })}
        />
        <AdvancedGeometryFields widget={widget} widgets={widgets} onChange={onChange} onConfigChange={onConfigChange} />
      </AdvancedStyleSection>
    </>
  )
}

function refreshLabel(ms: number, t: (key: string, options?: Record<string, unknown>) => string): string {
  if (ms === 0) return t('designer.httpTable.refreshOff')
  return t('designer.httpTable.refreshEvery', { seconds: ms / 1000 })
}

/** Columns as stored, without the widget's filtering (kind and sub line kept, so editing one field keeps the rest). */
function rawColumns(value: unknown): HttpTableColumn[] {
  if (!Array.isArray(value)) return []
  return value.map((item) => {
    const { title, path, kind, subPath } = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    const column: HttpTableColumn = {
      title: typeof title === 'string' ? title : '',
      path: typeof path === 'string' ? path : '',
    }
    if ((HTTP_TABLE_COLUMN_KINDS as readonly unknown[]).includes(kind)) column.kind = kind as HttpTableColumnKind
    if (typeof subPath === 'string' && subPath) column.subPath = subPath
    return column
  })
}

/** One column: header text and the value path (commits on blur or Enter). */
function ColumnRow({
  column,
  onChange,
  onRemove,
}: {
  column: HttpTableColumn
  onChange: (patch: Partial<HttpTableColumn>) => void
  onRemove: () => void
}) {
  const { t } = useTranslation()
  const [titleDraft, setTitleDraft] = useState<string | null>(null)
  const [pathDraft, setPathDraft] = useState<string | null>(null)
  const [subPathDraft, setSubPathDraft] = useState<string | null>(null)
  const commit = (key: 'title' | 'path' | 'subPath', draft: string | null, set: (value: string | null) => void) => {
    if (draft !== null && draft.trim() !== column[key]) onChange({ [key]: draft.trim() })
    set(null)
  }
  const onEnter = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') event.currentTarget.blur()
  }

  return (
    <li className="space-y-1 rounded-lg border border-border/70 p-1.5">
      <div className="flex items-center gap-1.5">
        <Input
          value={titleDraft ?? column.title}
          placeholder={t('designer.httpTable.columnTitle')}
          onChange={(event) => setTitleDraft(event.target.value)}
          onBlur={() => commit('title', titleDraft, setTitleDraft)}
          onKeyDown={onEnter}
          aria-label={t('designer.httpTable.columnTitle')}
          className="h-7 min-w-0 flex-1 px-2 text-xs"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onRemove}
          aria-label={t('designer.httpTable.removeColumn')}
        >
          <Trash2 size={13} />
        </Button>
      </div>
      <Input
        value={pathDraft ?? column.path}
        placeholder="roles[0].name"
        onChange={(event) => setPathDraft(event.target.value)}
        onBlur={() => commit('path', pathDraft, setPathDraft)}
        onKeyDown={onEnter}
        aria-label={t('designer.httpTable.columnPath')}
        className="h-7 px-2 font-mono text-xs"
      />
      <div className="grid grid-cols-2 gap-1.5">
        <SelectControl<HttpTableColumnKind>
          label={t('designer.httpTable.columnKind')}
          value={column.kind ?? 'text'}
          options={HTTP_TABLE_COLUMN_KINDS.map((kind) => ({
            value: kind,
            label: t(`designer.httpTable.kinds.${kind}`),
          }))}
          onChange={(kind) => onChange({ kind })}
        />
        <Input
          value={subPathDraft ?? column.subPath ?? ''}
          placeholder={t('designer.httpTable.columnSubPath')}
          onChange={(event) => setSubPathDraft(event.target.value)}
          onBlur={() => commit('subPath', subPathDraft, setSubPathDraft)}
          onKeyDown={onEnter}
          aria-label={t('designer.httpTable.columnSubPath')}
          className="h-7 self-end px-2 font-mono text-xs"
        />
      </div>
    </li>
  )
}
