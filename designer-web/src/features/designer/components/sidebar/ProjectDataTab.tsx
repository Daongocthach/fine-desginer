import { useMemo, useState } from 'react'
import { Database, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Tag } from '@/features/tags/tag.types'
import { useProjectTags } from '@/features/tags/use-tags'
import type { TagValueSnapshot } from '@/features/designer/binding-values'
import { cn } from '@/lib/utils'

export interface ProjectDataTabProps {
  projectId: string
  tagValues?: TagValueSnapshot
}

interface TableTagItem {
  id: string
  name: string
  type: string
  address?: string
}

function normalizeDataType(rawType?: string | null): string {
  const t = (rawType || '').toLowerCase()
  if (t.includes('int')) return 'int'
  if (t.includes('bool')) return 'bool'
  if (t.includes('float') || t.includes('real')) return 'float'
  if (t.includes('str') || t.includes('text')) return 'string'
  if (t.includes('double')) return 'float'
  return t || 'int'
}

const EMPTY_TAGS: Tag[] = []

export default function ProjectDataTab({ projectId }: ProjectDataTabProps) {
  const tagsQuery = useProjectTags(projectId)
  const projectTags = tagsQuery.data ?? EMPTY_TAGS
  const loading = tagsQuery.isFetching
  const [search, setSearch] = useState('')
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null)

  const allTags = useMemo<TableTagItem[]>(() => {
    return projectTags.map((pt: Tag) => ({
      id: pt.id,
      name: pt.name,
      type: normalizeDataType(pt.dataType),
      address: pt.address ?? undefined,
    }))
  }, [projectTags])

  // Filter tags according to search query
  const filteredTags = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return allTags
    return allTags.filter((t) => t.name.toLowerCase().includes(q) || t.type.toLowerCase().includes(q))
  }, [allTags, search])

  const handleSelectRow = (tag: TableTagItem) => {
    setSelectedTagId(tag.id)
  }

  return (
    <div className="flex h-full flex-col bg-white text-slate-800 dark:bg-[#080e1a] dark:text-slate-200">
      {/* Top Header Bar */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200/80 bg-slate-50/50 px-3.5 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <div className="flex items-center gap-2">
          <Database size={15} className="text-blue-600 dark:text-blue-400" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white">Quản lý biến</span>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {allTags.length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void tagsQuery.refetch()}
            disabled={loading}
            className="h-7 w-7 p-0 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            title="Làm mới biến"
            aria-label="Làm mới biến"
          >
            <RefreshCw size={13} className={cn(loading && 'animate-spin')} />
          </Button>
        </div>
      </div>

      {/* Search Bar - Exactly matching the image layout: Search [   ✕] */}
      <div className="shrink-0 border-b border-slate-100 p-3 dark:border-slate-800/80">
        <div className="flex items-center gap-3">
          <label htmlFor="tag-search-input" className="text-xs font-medium text-slate-600 dark:text-slate-400 shrink-0">
            Tìm kiếm
          </label>
          <div className="relative flex-1">
            <input
              id="tag-search-input"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên hoặc kiểu biến…"
              className="h-7.5 w-full rounded border border-slate-300/80 bg-white px-2 pr-7 text-xs text-slate-900 outline-none transition focus:border-cyan-600 focus:ring-1 focus:ring-cyan-600 dark:border-slate-700 dark:bg-[#0c1629] dark:text-slate-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Xoá tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table Header: NAME and TYPE with Teal accent line */}
      <div className="shrink-0 border-b-2 border-[#00838f] bg-white px-3 py-2 dark:border-[#00838f] dark:bg-[#080e1a]">
        <div className="flex items-center justify-between text-[11px] font-bold tracking-wider text-slate-700 dark:text-slate-300 uppercase">
          <span>TÊN BIẾN</span>
          <span>KIỂU</span>
        </div>
      </div>

      {/* Table Rows List */}
      <div className="min-h-0 flex-1 overflow-y-auto font-sans select-none">
        {tagsQuery.isError ? (
          <div className="py-12 px-4 text-center text-xs text-rose-600 dark:text-rose-400" role="alert">
            {tagsQuery.error instanceof Error ? tagsQuery.error.message : 'Không thể tải danh sách biến.'}
          </div>
        ) : filteredTags.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            {search ? `Không tìm thấy biến phù hợp với "${search}"` : 'Dự án chưa có biến nào.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {filteredTags.map((tag) => {
              const isSelected = selectedTagId === tag.id

              return (
                <div
                  key={tag.id}
                  onClick={() => handleSelectRow(tag)}
                  className={cn(
                    'flex cursor-pointer items-center justify-between px-3 py-2 text-xs transition-colors',
                    isSelected
                      ? 'bg-[#cce5ff] text-slate-900 font-medium dark:bg-[#143152] dark:text-sky-100'
                      : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-850/40',
                  )}
                >
                  <span className="truncate pr-4" title={tag.name}>
                    {tag.name}
                  </span>
                  <span
                    className={cn(
                      'shrink-0 text-right',
                      isSelected ? 'text-slate-800 dark:text-sky-200' : 'text-slate-500 dark:text-slate-400',
                    )}
                  >
                    {tag.type}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
