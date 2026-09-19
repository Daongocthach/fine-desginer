import { useMemo, useState, type DragEvent } from 'react'
import { Braces, PanelLeftClose, Plus } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import JsonEditorPanel, { type JsonEditorPanelProps } from './JsonEditorPanel'
import { Blocks, DEFAULT_PALETTE, DESIGNER_WIDGET_MIME } from './designer-sidebar.constants'
import type { DesignerPaletteItem } from './designer-sidebar.constants'
export type { DesignerPaletteItem } from './designer-sidebar.constants'

export type DesignerSidebarMode = 'components' | 'json'

export interface DesignerSidebarProps {
  /** The last successfully persisted JSON document. */
  jsonValue: string
  /** Called by the JSON panel only after explicit Save & apply. */
  onJsonSave: JsonEditorPanelProps['onSave']
  /** Override the built-in palette while keeping the same drag payload contract. */
  paletteItems?: readonly DesignerPaletteItem[]
  /** Called after the standard drag payload has been written to dataTransfer. */
  onWidgetDragStart?: (event: DragEvent<HTMLButtonElement>, item: DesignerPaletteItem) => void
  /** Optional shortcut for inserting a component without dragging. */
  onWidgetClick?: (item: DesignerPaletteItem) => void
  validateJson?: JsonEditorPanelProps['validate']
  activeMode?: DesignerSidebarMode
  defaultMode?: DesignerSidebarMode
  onModeChange?: (mode: DesignerSidebarMode) => void
  disabled?: boolean
  savingJson?: boolean
  selectedWidgetId?: string | null
  documentDirty?: boolean
  className?: string
  onClose?: () => void
}

function getDragPayload(item: DesignerPaletteItem) {
  return JSON.stringify({
    type: item.type,
    defaultSize: item.defaultSize,
    defaultConfig: item.defaultConfig,
  })
}

export default function DesignerSidebar({
  jsonValue,
  onJsonSave,
  paletteItems = DEFAULT_PALETTE,
  onWidgetDragStart,
  onWidgetClick,
  validateJson,
  activeMode,
  defaultMode = 'components',
  onModeChange,
  disabled = false,
  savingJson = false,
  selectedWidgetId,
  documentDirty = false,
  className,
  onClose,
}: DesignerSidebarProps) {
  const [internalMode, setInternalMode] = useState<DesignerSidebarMode>(defaultMode)
  const [search, setSearch] = useState('')
  const mode = activeMode ?? internalMode

  const groupedItems = useMemo(() => {
    const query = search.trim().toLowerCase()
    const filtered = paletteItems.filter((item) => {
      if (!query) return true
      return `${item.label} ${item.type} ${item.category ?? ''}`.toLowerCase().includes(query)
    })

    return filtered.reduce<Record<string, DesignerPaletteItem[]>>((groups, item) => {
      const category = item.category || 'Components'
      ;(groups[category] ||= []).push(item)
      return groups
    }, {})
  }, [paletteItems, search])

  const setMode = (nextMode: DesignerSidebarMode) => {
    setInternalMode(nextMode)
    onModeChange?.(nextMode)
  }

  const handleDragStart = (event: DragEvent<HTMLButtonElement>, item: DesignerPaletteItem) => {
    event.dataTransfer.setData(DESIGNER_WIDGET_MIME, getDragPayload(item))
    // Keep application/json for compatibility with the existing WidgetLibrary/canvas drop handler.
    event.dataTransfer.setData('application/json', getDragPayload(item))
    event.dataTransfer.effectAllowed = 'copy'
    onWidgetDragStart?.(event, item)
  }

  return (
    <aside
      className={cn('flex h-full w-72 shrink-0 flex-col border-r border-slate-800/80 bg-[#080e1a] text-xs', className)}
    >
      <div
        role="tablist"
        aria-label="Designer sidebar modes"
        className="flex shrink-0 items-center border-b border-slate-800/80 bg-[#09101d] px-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'components'}
          onClick={() => setMode('components')}
          className={cn(
            'flex flex-1 items-center justify-center gap-1.5 border-b-2 py-2.5 font-semibold transition',
            mode === 'components'
              ? 'border-blue-500 bg-blue-600/10 text-blue-300'
              : 'border-transparent text-slate-400 hover:text-slate-200',
          )}
        >
          <Blocks size={14} aria-hidden="true" />
          Components
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'json'}
          onClick={() => setMode('json')}
          className={cn(
            'flex flex-1 items-center justify-center gap-1.5 border-b-2 py-2.5 font-semibold transition',
            mode === 'json'
              ? 'border-blue-500 bg-blue-600/10 text-blue-300'
              : 'border-transparent text-slate-400 hover:text-slate-200',
          )}
        >
          <Braces size={14} aria-hidden="true" />
          JSON
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            title="Đóng thanh bên trái"
            aria-label="Đóng thanh bên trái"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
          >
            <PanelLeftClose size={15} aria-hidden="true" />
          </button>
        )}
      </div>

      {mode === 'components' ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-slate-800/60 p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-slate-200">Component library</p>
                <p className="mt-0.5 text-[10px] text-slate-500">Kéo component vào canvas để thêm</p>
              </div>
              <Plus size={15} className="text-slate-500" aria-hidden="true" />
            </div>
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm component…"
              aria-label="Tìm component"
              disabled={disabled}
              className="mt-3 h-8 border-slate-800 bg-[#0c1424] text-xs text-slate-200 placeholder:text-slate-500"
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {Object.keys(groupedItems).length === 0 ? (
              <p className="rounded-md border border-dashed border-slate-800 p-4 text-center text-[11px] text-slate-500">
                Không tìm thấy component.
              </p>
            ) : (
              <div className="space-y-4">
                {Object.entries(groupedItems).map(([category, items]) => (
                  <section key={category} aria-label={category}>
                    <h2 className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      {category}
                    </h2>
                    <div className="grid grid-cols-2 gap-2">
                      {items.map((item) => {
                        const Icon = item.icon ?? Blocks
                        return (
                          <button
                            key={item.type}
                            type="button"
                            draggable={!disabled}
                            disabled={disabled}
                            onDragStart={(event) => handleDragStart(event, item)}
                            onClick={() => onWidgetClick?.(item)}
                            title={item.description || `Kéo ${item.label} vào canvas`}
                            className="group flex min-h-[68px] cursor-grab flex-col items-center justify-center gap-1 rounded-lg border border-slate-800/80 bg-[#0b1324] p-2 text-center transition hover:border-blue-500/60 hover:bg-[#112344] active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Icon
                              size={19}
                              className="text-slate-400 transition group-hover:text-blue-300"
                              aria-hidden="true"
                            />
                            <span className="w-full truncate text-[10px] text-slate-300 group-hover:text-slate-100">
                              {item.label}
                            </span>
                            <span className="font-mono text-[9px] text-slate-600">{item.type}</span>
                          </button>
                        )
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <JsonEditorPanel
          value={jsonValue}
          focusWidgetId={selectedWidgetId}
          documentDirty={documentDirty}
          onSave={onJsonSave}
          validate={validateJson}
          disabled={disabled}
          saving={savingJson}
        />
      )}
    </aside>
  )
}
