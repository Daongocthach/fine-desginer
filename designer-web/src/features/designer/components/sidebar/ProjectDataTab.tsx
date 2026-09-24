import { useMemo, useState } from 'react'
import { Database, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/sonner'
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
  isMock?: boolean
}

// Exact tags from the reference image
const MOCK_IMAGE_TAGS: TableTagItem[] = [
  { id: 't-1', name: 'Systemzeit', type: 'int', isMock: true },
  { id: 't-2', name: 'SBool', type: 'bool', isMock: true },
  { id: 't-3', name: 'SInt', type: 'int', isMock: true },
  { id: 't-4', name: 'SFloat', type: 'float', isMock: true },
  { id: 't-5', name: 'SString', type: 'string', isMock: true },
  { id: 't-6', name: 'variable1', type: 'int', isMock: true },
  { id: 't-7', name: 'Custom.Bonus.Date1', type: 'string', isMock: true },
  { id: 't-8', name: 'Custom.Bonus.TotalBonus1', type: 'int', isMock: true },
  { id: 't-9', name: 'Custom.Bonus.Date2', type: 'string', isMock: true },
  { id: 't-10', name: 'Custom.Bonus.TotalBonus2', type: 'int', isMock: true },
  { id: 't-11', name: 'Custom.Bonus.Date3', type: 'string', isMock: true },
  { id: 't-12', name: 'Custom.Bonus.TotalBonus3', type: 'int', isMock: true },
]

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
  // Default selected tag to match the highlighted row in the image
  const [selectedTagId, setSelectedTagId] = useState<string>('t-7')

  // Combine project tags with mock tags (fallback or append)
  const allTags = useMemo<TableTagItem[]>(() => {
    if (projectTags.length === 0) {
      return MOCK_IMAGE_TAGS
    }

    const realItems: TableTagItem[] = projectTags.map((pt: Tag) => ({
      id: pt.id,
      name: pt.name,
      type: normalizeDataType(pt.dataType),
      address: pt.address ?? undefined,
      isMock: false,
    }))

    // Keep unique by name, giving real project tags priority
    const names = new Set(realItems.map((r) => r.name))
    const remainingMocks = MOCK_IMAGE_TAGS.filter((m) => !names.has(m.name))
    return [...realItems, ...remainingMocks]
  }, [projectTags])

  // Filter tags according to search query
  const filteredTags = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return allTags
    return allTags.filter((t) => t.name.toLowerCase().includes(q) || t.type.toLowerCase().includes(q))
  }, [allTags, search])

  const handleSelectRow = (tag: TableTagItem) => {
    setSelectedTagId(tag.id)
    void navigator.clipboard.writeText(tag.name)
    toast.success(`Đã chọn và sao chép tag: "${tag.name}"`)
  }

  return (
    <div className="flex h-full flex-col bg-white text-slate-800 dark:bg-[#080e1a] dark:text-slate-200">
      {/* Top Header Bar */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200/80 bg-slate-50/50 px-3.5 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <div className="flex items-center gap-2">
          <Database size={15} className="text-blue-600 dark:text-blue-400" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white">Quản lý Tag</span>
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
            title="Làm mới tags"
            aria-label="Làm mới tags"
          >
            <RefreshCw size={13} className={cn(loading && 'animate-spin')} />
          </Button>
        </div>
      </div>

      {/* Search Bar - Exactly matching the image layout: Search [   ✕] */}
      <div className="shrink-0 border-b border-slate-100 p-3 dark:border-slate-800/80">
        <div className="flex items-center gap-3">
          <label htmlFor="tag-search-input" className="text-xs font-medium text-slate-600 dark:text-slate-400 shrink-0">
            Search
          </label>
          <div className="relative flex-1">
            <input
              id="tag-search-input"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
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
          <span>NAME</span>
          <span>TYPE</span>
        </div>
      </div>

      {/* Table Rows List */}
      <div className="min-h-0 flex-1 overflow-y-auto font-sans select-none">
        {filteredTags.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            Không tìm thấy tag phù hợp với "{search}"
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
                  <span className={cn('shrink-0 text-right', isSelected ? 'text-slate-800 dark:text-sky-200' : 'text-slate-500 dark:text-slate-400')}>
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
