import { useEffect, useMemo, useState } from 'react'
import { Link2, Plus, Trash2 } from 'lucide-react'
import { tagsApi } from '@/api/tags.api'
import type { DesignerTag, DesignerWidget, WidgetBinding, WidgetBindingType } from '../designer.types'
import { tagBelongsToProject } from '../binding-values'

export interface DataBindingPanelProps {
  projectId?: string
  widget?: DesignerWidget | null
  /** Pass already-loaded project tags to avoid a duplicate request. */
  tags?: DesignerTag[]
  onChange?: (bindings: WidgetBinding[]) => void
  disabled?: boolean
  className?: string
}

const BINDING_TYPES: readonly WidgetBindingType[] = ['READ', 'WRITE', 'TWO_WAY']

function defaultProperty(type?: string): string {
  switch (type?.toUpperCase()) {
    case 'TEXT':
      return 'text'
    case 'BUTTON':
    case 'PUSH_BUTTON':
      return 'disabled'
    case 'INDICATOR':
    case 'LED':
      return 'value'
    case 'IMAGE':
      return 'src'
    case 'CHART':
      return 'series'
    default:
      return 'value'
  }
}

function propertyOptions(widget: DesignerWidget): string[] {
  const schema = widget.definition?.propertySchema
  if (schema && typeof schema === 'object' && !Array.isArray(schema)) {
    const bindable = (schema as { bindable?: unknown }).bindable
    if (Array.isArray(bindable) && bindable.every((property) => typeof property === 'string')) {
      return [...new Set(bindable as string[])]
    }
  }
  const byType: Record<string, string[]> = {
    TEXT: ['text', 'color', 'visible'],
    BUTTON: ['text', 'disabled', 'visible'],
    PUSH_BUTTON: ['text', 'disabled', 'visible'],
    INDICATOR: ['value', 'state', 'visible'],
    LED: ['value', 'color', 'visible'],
    GAUGE: ['value', 'color', 'visible'],
    CHART: ['series', 'visible'],
    IMAGE: ['src', 'opacity', 'visible'],
  }
  return byType[widget.type.toUpperCase()] ?? ['value', 'visible']
}

function tagLabel(tag: DesignerTag): string {
  return `${tag.name}${tag.address ? ` · ${tag.address}` : ''}`
}

export default function DataBindingPanel({
  projectId,
  widget,
  tags: providedTags,
  onChange,
  disabled = false,
  className,
}: DataBindingPanelProps) {
  const [fetchedTags, setFetchedTags] = useState<DesignerTag[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (providedTags || !projectId) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      setLoading(true)
      tagsApi
        .list(projectId)
        .then((nextTags) => {
          if (!cancelled) setFetchedTags(nextTags.filter((tag) => tagBelongsToProject(tag, projectId)))
        })
        .catch((requestError) => {
          if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Không thể tải tag.')
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    }, 0)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [projectId, providedTags])

  const tags = useMemo(
    () => (providedTags ?? fetchedTags).filter((tag) => tagBelongsToProject(tag, projectId)),
    [fetchedTags, projectId, providedTags],
  )

  if (!widget) {
    return (
      <div className={className || 'binding-info'}>
        <strong>Liên kết dữ liệu</strong>
        <p>Chọn một widget để cấu hình tag.</p>
      </div>
    )
  }

  const bindings = widget.bindings ?? []
  const availableProperties = propertyOptions(widget)
  const updateBindings = (next: WidgetBinding[]) =>
    onChange?.(next.map((binding) => ({ ...binding, widgetId: widget.id })))

  const updateBinding = (index: number, patch: Partial<WidgetBinding>) => {
    updateBindings(
      bindings.map((binding, bindingIndex) => (bindingIndex === index ? { ...binding, ...patch } : binding)),
    )
  }

  const addBinding = () => {
    const firstTag = tags[0]
    if (!firstTag) return
    updateBindings([
      ...bindings,
      {
        widgetId: widget.id,
        tagId: firstTag.id,
        property: defaultProperty(widget.type),
        bindingType: 'READ',
        transform: {},
      },
    ])
  }

  return (
    <section className={className || 'space-y-3'} aria-label="Widget data binding">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
            <Link2 size={14} className="text-blue-600 dark:text-blue-400" /> Data Binding
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Gắn property của widget với tag trong project.</p>
        </div>
        <button
          type="button"
          onClick={addBinding}
          disabled={disabled || loading || tags.length === 0}
          className="inline-flex items-center gap-1 rounded border border-blue-500/50 bg-blue-50 px-2 py-1 text-[11px] text-blue-600 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-blue-500/50 dark:bg-transparent dark:text-blue-300 dark:hover:bg-blue-500/10"
        >
          <Plus size={13} /> Thêm
        </button>
      </div>

      {loading && <p className="text-[11px] text-slate-500">Đang tải tag…</p>}
      {error && (
        <p
          role="alert"
          className="rounded border border-rose-200 bg-rose-50 p-2 text-[11px] text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
        >
          {error}
        </p>
      )}
      {!loading && tags.length === 0 && (
        <p className="rounded border border-dashed border-slate-300 p-3 text-[11px] text-slate-500 dark:border-slate-700">
          Project chưa có tag khả dụng.
        </p>
      )}

      <div className="space-y-2">
        {bindings.map((binding, index) => (
          <div
            key={binding.id ?? `${binding.tagId}-${binding.property}-${index}`}
            className="space-y-2 rounded border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-[#0b1424]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Binding {index + 1}
              </span>
              <button
                type="button"
                aria-label={`Xóa binding ${index + 1}`}
                onClick={() => updateBindings(bindings.filter((_, bindingIndex) => bindingIndex !== index))}
                disabled={disabled}
                className="rounded p-1 text-rose-600 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
              >
                <Trash2 size={13} className="text-rose-600 dark:text-rose-400" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="text-[10px] text-slate-500">Tag</span>
              <select
                value={binding.tagId ?? ''}
                onChange={(event) => updateBinding(index, { tagId: event.target.value })}
                disabled={disabled}
                className="h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#080e1a] dark:text-slate-200"
              >
                <option value="">Chọn tag…</option>
                {tags.map((tag) => (
                  <option key={tag.id} value={tag.id}>
                    {tagLabel(tag)}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[10px] text-slate-500">Property</span>
                <select
                  value={binding.property ?? ''}
                  onChange={(event) => updateBinding(index, { property: event.target.value })}
                  disabled={disabled}
                  className="h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#080e1a] dark:text-slate-200"
                >
                  {!availableProperties.includes(binding.property ?? '') && binding.property && (
                    <option value={binding.property}>{binding.property}</option>
                  )}
                  {availableProperties.map((property) => (
                    <option key={property} value={property}>
                      {property}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] text-slate-500">Mode</span>
                <select
                  value={binding.bindingType ?? 'READ'}
                  onChange={(event) => updateBinding(index, { bindingType: event.target.value as WidgetBindingType })}
                  disabled={disabled}
                  className="h-8 w-full rounded border border-slate-200 bg-white px-2 text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-[#080e1a] dark:text-slate-200"
                >
                  {BINDING_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        ))}
      </div>
      {bindings.length > 0 && (
        <p className="text-[10px] text-slate-500">Binding chỉ được ghi vào server khi bạn lưu thiết kế.</p>
      )}
    </section>
  )
}
