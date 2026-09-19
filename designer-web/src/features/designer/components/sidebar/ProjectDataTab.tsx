import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Plus,
  RefreshCw,
  Search,
  Server,
  Tag as TagIcon,
  Zap,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/sonner'
import { tagsApi } from '@/api/tags.api'
import type { Tag } from '@/features/tags/tag.types'
import type { TagValueSnapshot } from '@/features/designer/binding-values'
import { cn } from '@/lib/utils'

export interface ProjectDataTabProps {
  projectId: string
  tagValues?: TagValueSnapshot
}

const TYPE_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  REAL: {
    bg: 'bg-sky-500/10 dark:bg-sky-500/15',
    text: 'text-sky-600 dark:text-sky-400',
    border: 'border-sky-500/30',
  },
  FLOAT: {
    bg: 'bg-sky-500/10 dark:bg-sky-500/15',
    text: 'text-sky-600 dark:text-sky-400',
    border: 'border-sky-500/30',
  },
  INT: {
    bg: 'bg-emerald-500/10 dark:bg-emerald-500/15',
    text: 'text-emerald-600 dark:text-emerald-400',
    border: 'border-emerald-500/30',
  },
  INTEGER: {
    bg: 'bg-emerald-500/10 dark:bg-emerald-500/15',
    text: 'text-emerald-600 dark:text-emerald-400',
    border: 'border-emerald-500/30',
  },
  BOOL: {
    bg: 'bg-purple-500/10 dark:bg-purple-500/15',
    text: 'text-purple-600 dark:text-purple-400',
    border: 'border-purple-500/30',
  },
  BOOLEAN: {
    bg: 'bg-purple-500/10 dark:bg-purple-500/15',
    text: 'text-purple-600 dark:text-purple-400',
    border: 'border-purple-500/30',
  },
  STRING: {
    bg: 'bg-amber-500/10 dark:bg-amber-500/15',
    text: 'text-amber-600 dark:text-amber-400',
    border: 'border-amber-500/30',
  },
}

export default function ProjectDataTab({ projectId, tagValues = {} }: ProjectDataTabProps) {
  const [tags, setTags] = useState<Tag[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})

  const loadTags = useCallback(async () => {
    setLoading(true)
    try {
      const list = await tagsApi.list(projectId)
      setTags(list)
    } catch {
      setTags([])
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadTags(), 0)
    return () => window.clearTimeout(timer)
  }, [loadTags])

  // Lọc tags theo từ khóa
  const filteredTags = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return tags
    return tags.filter((t) => {
      return `${t.name} ${t.address || ''} ${t.dataType ?? ''} ${t.datasource?.name ?? ''}`
        .toLowerCase()
        .includes(query)
    })
  }, [tags, search])

  // Nhóm tags theo Data Source thực tế
  const groupedByDatasource = useMemo(() => {
    const groups: { name: string; datasourceId: string; tags: Tag[] }[] = []
    const map = new Map<string, Tag[]>()

    filteredTags.forEach((tag) => {
      const dsKey = tag.datasource?.name || (tag.datasourceId ? 'Data Source' : 'Internal / Memory')
      const list = map.get(dsKey) ?? []
      list.push(tag)
      map.set(dsKey, list)
    })

    map.forEach((itemTags, dsName) => {
      groups.push({
        name: dsName,
        datasourceId: itemTags[0]?.datasourceId || 'internal',
        tags: itemTags,
      })
    })

    return groups
  }, [filteredTags])

  const toggleGroup = (groupName: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }))
  }

  const copyTagName = (name: string) => {
    void navigator.clipboard.writeText(name)
    toast.success(`Đã sao chép tag: "${name}"`)
  }

  const getLiveValue = (tag: Tag) => {
    const val = tagValues[tag.name] ?? tagValues[tag.id] ?? tagValues[tag.address]
    if (val === undefined || val === null) return null
    if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE'
    if (typeof val === 'number') return Number.isInteger(val) ? String(val) : val.toFixed(2)
    return String(val)
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header Panel */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200/80 bg-slate-50/50 px-3.5 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <div className="flex items-center gap-2">
          <Database size={15} className="text-blue-600 dark:text-blue-400" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white">Tags</span>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {tags.length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void loadTags()}
            disabled={loading}
            className="h-7 w-7 p-0 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            title="Làm mới tags"
            aria-label="Làm mới tags"
          >
            <RefreshCw size={13} className={cn(loading && 'animate-spin')} />
          </Button>
          <Button asChild size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs">
            <Link to={`/projects/${projectId}/data-sources`}>
              <Plus size={12} />
              <span>Thêm</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Search Bar */}
      {(tags.length > 0 || search) && (
        <div className="shrink-0 border-b border-slate-200/80 p-2.5 dark:border-slate-800/80">
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tag theo tên, địa chỉ..."
              className="h-8 border-slate-200/90 bg-white pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:border-blue-500 focus-visible:ring-1 focus-visible:ring-blue-500 dark:border-slate-800 dark:bg-[#0c1629] dark:text-slate-100 dark:placeholder:text-slate-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Xoá tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      )}

      {/* Content Area */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {loading && tags.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-400">
            <RefreshCw size={18} className="animate-spin text-blue-500 mb-2" />
            <span className="text-xs">Đang tải tags...</span>
          </div>
        ) : tags.length === 0 ? (
          /* Empty state: Không có tag */
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300/80 bg-slate-50/50 px-4 py-8 text-center dark:border-slate-800 dark:bg-slate-900/20">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400 mb-3">
              <TagIcon size={20} />
            </div>
            <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Chưa có Tag nào trong dự án</h4>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 max-w-[200px]">
              Tạo tag để liên kết và hiển thị dữ liệu thời gian thực trên màn hình SCADA.
            </p>
            <Button asChild size="sm" className="mt-3.5 h-7 gap-1 px-3 text-xs">
              <Link to={`/projects/${projectId}/data-sources`}>
                <Plus size={12} />
                <span>Tạo Tag mới</span>
              </Link>
            </Button>
          </div>
        ) : filteredTags.length === 0 ? (
          /* Không tìm thấy tag theo search */
          <div className="py-8 text-center text-xs text-slate-400">Không tìm thấy tag phù hợp với "{search}"</div>
        ) : (
          /* Danh sách Tag nhóm theo Datasource thực tế */
          <div className="space-y-3">
            {groupedByDatasource.map((group) => {
              const isCollapsed = collapsedGroups[group.name]
              const showGroupHeader = groupedByDatasource.length > 1 || group.name !== 'Internal / Memory'

              return (
                <div key={group.name} className="space-y-1.5">
                  {/* Tiêu đề nhóm Data Source (chỉ hiển thị khi có phân nhóm rõ ràng) */}
                  {showGroupHeader && (
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.name)}
                      className="flex w-full cursor-pointer items-center justify-between rounded-md px-1.5 py-1 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/60"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-slate-400">
                          {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                        </span>
                        <Server size={12} className="text-blue-500 shrink-0" />
                        <span className="truncate text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {group.name}
                        </span>
                      </div>
                      <span className="rounded bg-slate-200/80 px-1.5 py-0.2 text-[9px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                        {group.tags.length}
                      </span>
                    </button>
                  )}

                  {/* Danh sách Tags trong nhóm */}
                  {!isCollapsed && (
                    <div className="space-y-1.5">
                      {group.tags.map((tag) => {
                        const typeUpper = tag.dataType?.toUpperCase() || 'UNKNOWN'
                        const typeStyle = TYPE_COLORS[typeUpper] ?? {
                          bg: 'bg-slate-500/10 dark:bg-slate-500/15',
                          text: 'text-slate-600 dark:text-slate-400',
                          border: 'border-slate-500/30',
                        }
                        const liveVal = getLiveValue(tag)

                        return (
                          <div
                            key={tag.id}
                            className="group relative rounded-lg border border-slate-200/80 bg-white p-2 shadow-2xs transition-all hover:border-blue-400/60 dark:border-slate-800 dark:bg-[#0c1629] dark:hover:border-blue-500/50"
                          >
                            {/* Dòng 1: Tag Name + Kiểu dữ liệu + Giá trị Live */}
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <TagIcon size={12} className="shrink-0 text-slate-400" />
                                <span
                                  className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200"
                                  title={tag.name}
                                >
                                  {tag.name}
                                </span>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {liveVal !== null && (
                                  <span
                                    className="flex items-center gap-0.5 rounded bg-blue-500/10 px-1.5 py-0.2 font-mono text-[10px] font-bold text-blue-600 dark:bg-blue-500/20 dark:text-blue-300"
                                    title={`Giá trị hiện tại: ${liveVal}`}
                                  >
                                    <Zap size={9} />
                                    <span>{liveVal}</span>
                                  </span>
                                )}
                                <span
                                  className={cn(
                                    'rounded border px-1.5 py-0.2 font-mono text-[9px] font-semibold uppercase',
                                    typeStyle.bg,
                                    typeStyle.text,
                                    typeStyle.border,
                                  )}
                                >
                                  {tag.dataType}
                                </span>
                              </div>
                            </div>

                            {/* Dòng 2: Address + Unit + Nút Copy */}
                            <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                              <div className="flex items-center gap-1 min-w-0 font-mono truncate">
                                <span className="truncate" title={tag.address || 'internal'}>
                                  {tag.address || 'internal'}
                                </span>
                                {tag.unit && (
                                  <span className="rounded bg-slate-100 px-1 py-0.2 text-[9px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                    {tag.unit}
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => copyTagName(tag.name)}
                                title="Sao chép tên tag để gán widget"
                                className="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400 cursor-pointer transition-colors"
                              >
                                <Copy size={10} />
                                <span>Copy</span>
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
