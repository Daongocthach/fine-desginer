import { useMemo, useState } from 'react'
import { ChevronDown, Database, RefreshCw, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
  source?: string
  externalId?: string
  access?: string | null
  unit?: string | null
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
      source: pt.datasource?.name,
      externalId: pt.externalId,
      access: pt.access,
      unit: pt.unit,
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

  const selectedTag = allTags.find((tag) => tag.id === selectedTagId) ?? filteredTags[0] ?? allTags[0]

  return (
    <div className="flex h-full min-h-0 flex-col bg-white text-slate-800 dark:bg-[#080e1a] dark:text-slate-200">
      {/* Top Header Bar */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200/80 bg-slate-50/50 px-5 pr-14 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <div className="flex items-center gap-2">
          <Database size={15} className="text-blue-600 dark:text-blue-400" />
          <span className="text-sm font-semibold text-slate-900 dark:text-white">Quản lý biến</span>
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

      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(0,1fr)_340px]">
        <section className="flex min-h-0 flex-col border-r border-slate-200 dark:border-slate-800">
          {/* Search Bar */}
          <div className="shrink-0 border-b border-slate-100 p-4 dark:border-slate-800/80">
            <Label htmlFor="tag-search-input" variant="small" className="mb-2 block">
              Tìm kiếm biến
            </Label>
            <div className="relative max-w-md">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" size={14} />
              <Input
                id="tag-search-input"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo tên hoặc kiểu biến…"
                className="h-9 pl-8 pr-8 text-xs"
              />
              {search && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setSearch('')}
                  aria-label="Xoá tìm kiếm"
                  className="absolute right-1 top-1/2 h-6 w-6 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X size={12} />
                </Button>
              )}
            </div>
          </div>

          {/* Table Header */}
          <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_160px] border-b-2 border-cyan-600 bg-white px-4 py-2.5 text-[11px] font-bold tracking-wider text-slate-700 uppercase dark:bg-[#080e1a] dark:text-slate-300">
            <span>Tên biến</span>
            <span>Kiểu dữ liệu</span>
          </div>

          {/* Table Rows List */}
          <div className="min-h-0 flex-1 select-none overflow-y-auto font-sans">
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
                    <Button
                      key={tag.id}
                      onClick={() => handleSelectRow(tag)}
                      type="button"
                      variant="ghost"
                      className={cn(
                        'grid h-10 w-full grid-cols-[minmax(0,1fr)_160px] justify-start rounded-none px-4 text-left text-xs font-normal transition-colors',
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
                    </Button>
                  )
                })}
              </div>
            )}
          </div>
          <div className="shrink-0 border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
            {filteredTags.length} biến
          </div>
        </section>

        <aside className="min-h-0 overflow-y-auto bg-slate-50/50 dark:bg-[#09101d]">
          {selectedTag ? (
            <div>
              <div className="border-b border-border bg-background px-5 py-4">
                <p className="text-[11px] font-medium text-muted-foreground">Chi tiết biến</p>
                <h3 className="mt-1 truncate text-base font-semibold" title={selectedTag.name}>
                  {selectedTag.name}
                </h3>
              </div>
              <DetailSection title="Thông tin chung">
                <DetailRow label="Tên biến" value={selectedTag.name} />
                <DetailRow label="Kiểu dữ liệu" value={selectedTag.type} />
                <DetailRow label="Quyền truy cập" value={selectedTag.access || '—'} />
                <DetailRow label="Đơn vị" value={selectedTag.unit || '—'} />
              </DetailSection>
              <DetailSection title="Nguồn dữ liệu">
                <DetailRow label="Data source" value={selectedTag.source || '—'} />
                <DetailRow label="Địa chỉ" value={selectedTag.address || '—'} mono />
                <DetailRow label="External ID" value={selectedTag.externalId || '—'} mono />
              </DetailSection>
            </div>
          ) : (
            <div className="grid h-full place-items-center px-6 text-center text-xs text-muted-foreground">
              Chọn một biến để xem thông tin chi tiết.
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}

function DetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-border bg-background px-5 py-4">
      <h4 className="mb-3 flex items-center justify-between text-[11px] font-bold tracking-wide text-cyan-700 uppercase dark:text-cyan-400">
        {title}
        <ChevronDown size={14} />
      </h4>
      <dl className="space-y-3">{children}</dl>
    </section>
  )
}

function DetailRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="mb-1 text-[11px] text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          'min-h-9 break-words rounded-md border border-border bg-muted/30 px-3 py-2 text-xs',
          mono && 'font-mono',
        )}
      >
        {value}
      </dd>
    </div>
  )
}
