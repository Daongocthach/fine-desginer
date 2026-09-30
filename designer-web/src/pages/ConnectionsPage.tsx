import { useMemo, useState } from 'react'
import { ArrowUpDown, Cable, Pencil, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ConnectionFormDialog } from '@/features/datasources/components/ConnectionFormDialog'
import {
  CONNECTION_PROTOCOLS,
  connectionEndpoint,
  type ConnectionProtocol,
} from '@/features/datasources/connection-protocols'
import { DeleteConnectionDialog } from '@/features/datasources/components/DeleteConnectionDialog'
import type { Datasource } from '@/features/datasources/datasource.types'
import { useDatasourceConnectionStatuses, useDatasources } from '@/features/datasources/use-datasources'
import DashboardLayout from '../layouts/DashboardLayout'

type SortField = 'name' | 'type' | 'endpoint' | 'projectCount' | 'tags'
type SortOrder = 'asc' | 'desc'

/** System page for global connections shared by every project. */
export default function ConnectionsPage() {
  const { t } = useTranslation()
  const datasourcesQuery = useDatasources()
  const datasources = useMemo(() => datasourcesQuery.data ?? [], [datasourcesQuery.data])
  const statusesQuery = useDatasourceConnectionStatuses(datasources.map(({ id }) => id))
  const [search, setSearch] = useState('')
  const [sortField, setSortField] = useState<SortField>('name')
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [formState, setFormState] = useState<{ datasource: Datasource | null } | null>(null)
  const [deleting, setDeleting] = useState<Datasource | null>(null)

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortOrder('asc')
    }
  }

  const filteredAndSorted = useMemo(() => {
    let result = [...datasources]
    const query = search.trim().toLowerCase()
    if (query) {
      result = result.filter(
        (datasource) =>
          datasource.name.toLowerCase().includes(query) ||
          (connectionEndpoint(datasource) ?? '').toLowerCase().includes(query),
      )
    }

    result.sort((a, b) => {
      let comparison = 0
      if (sortField === 'name') {
        comparison = a.name.localeCompare(b.name)
      } else if (sortField === 'type') {
        comparison = a.type.localeCompare(b.type)
      } else if (sortField === 'projectCount') {
        comparison = (a.projectCount ?? 0) - (b.projectCount ?? 0)
      } else if (sortField === 'tags') {
        comparison = (a._count?.tags ?? 0) - (b._count?.tags ?? 0)
      } else if (sortField === 'endpoint') {
        comparison = (connectionEndpoint(a) ?? '').localeCompare(connectionEndpoint(b) ?? '')
      }
      return sortOrder === 'asc' ? comparison : -comparison
    })

    return result
  }, [datasources, search, sortField, sortOrder])

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paginatedDatasources = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredAndSorted.slice(start, start + pageSize)
  }, [filteredAndSorted, safePage, pageSize])

  const statusBadge = (datasource: Datasource) => {
    const status = statusesQuery.data?.[datasource.id]
    if (!status || !status.supported) return <Badge variant="offline">Chưa xác định</Badge>
    return status.connected ? (
      <Badge variant="active">Đã kết nối</Badge>
    ) : (
      <Badge variant="destructive">Mất kết nối</Badge>
    )
  }

  const isFetching = datasourcesQuery.isFetching || statusesQuery.isFetching

  return (
    <DashboardLayout breadcrumb={t('nav.connections')}>
      <div className="flex-1 flex flex-col space-y-5 min-h-0">
        {datasourcesQuery.isError && (
          <div
            role="alert"
            className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 shrink-0 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            <span>
              {datasourcesQuery.error instanceof Error
                ? datasourcesQuery.error.message
                : 'Không thể tải danh sách kết nối.'}
            </span>
          </div>
        )}

        {/* Toolbar: Search & Action Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3 shrink-0">
          <div className="relative flex-1 max-w-sm">
            <Input
              type="text"
              label={t('common.searchLabel')}
              startIcon={<Search size={16} />}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Tìm theo tên hoặc endpoint…"
              className="pr-9"
            />
            {search && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => {
                  setSearch('')
                  setPage(1)
                }}
                aria-label={t('common.clearSearch')}
                title={t('common.clearSearch')}
                className="absolute bottom-1 right-1 text-muted-foreground hover:text-foreground"
              >
                <X size={14} />
              </Button>
            )}
          </div>

          <div className="flex items-end gap-2.5 flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => void Promise.all([datasourcesQuery.refetch(), statusesQuery.refetch()])}
              disabled={isFetching}
              aria-label="Làm mới danh sách kết nối"
              title="Làm mới danh sách kết nối"
            >
              <RefreshCw size={16} className={isFetching ? 'animate-spin' : undefined} />
            </Button>

            <Button
              type="button"
              onClick={() => setFormState({ datasource: null })}
              className="gap-2 font-semibold shadow-sm"
            >
              <Plus size={18} className="stroke-[2.5]" />
              <span>Thêm kết nối</span>
            </Button>
          </div>
        </div>

        {/* Content Area: Table View (Full Screen Height) */}
        {datasourcesQuery.isLoading ? (
          <div className="flex-1 min-h-[300px] rounded-2xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-[#0b1324] p-16 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-3" />
            <p className="text-sm font-medium">Đang tải danh sách kết nối…</p>
          </div>
        ) : filteredAndSorted.length === 0 ? (
          <div className="flex-1 min-h-[300px] rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 dark:border-slate-800 dark:bg-[#0b1324]/50 p-16 flex flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400">
            <Cable size={40} className="mx-auto mb-3.5 text-slate-400 dark:text-slate-600" />
            <h3 className="text-base font-semibold text-slate-800 dark:text-slate-300">
              {search ? 'Không có kết nối phù hợp' : 'Chưa có kết nối nào'}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              {search
                ? 'Thử thay đổi từ khóa tìm kiếm để tìm kết nối khác.'
                : 'Tạo kết nối mới để bắt đầu liên kết thiết bị và nguồn dữ liệu.'}
            </p>
            {!search && (
              <Button
                type="button"
                onClick={() => setFormState({ datasource: null })}
                className="mt-4 gap-1.5 text-white"
                size="sm"
              >
                <Plus size={15} /> Thêm kết nối
              </Button>
            )}
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-[#0b1324] overflow-hidden shadow-sm">
            <Table wrapperClassName="flex-1 overflow-auto min-h-[220px]" className="w-full min-w-[850px] text-left">
              <TableHeader className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 dark:bg-[#09101d] dark:border-slate-800/90 backdrop-blur shadow-xs">
                <TableRow className="border-b border-slate-200 dark:border-slate-800/90 hover:bg-transparent">
                  <TableHead className="py-3.5 px-4 font-semibold text-slate-600 dark:text-slate-400 min-w-[200px] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-200 transition cursor-pointer"
                    >
                      <span>Tên kết nối</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </TableHead>
                  <TableHead className="py-3.5 px-4 font-semibold text-slate-600 dark:text-slate-400 min-w-[130px] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('type')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-200 transition cursor-pointer"
                    >
                      <span>Giao thức</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </TableHead>
                  <TableHead className="py-3.5 px-4 font-semibold text-slate-600 dark:text-slate-400 min-w-[220px] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('endpoint')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-200 transition cursor-pointer"
                    >
                      <span>Endpoint</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </TableHead>
                  <TableHead className="py-3.5 px-4 font-semibold text-slate-600 dark:text-slate-400 text-right min-w-[90px] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('projectCount')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-200 transition cursor-pointer ml-auto"
                    >
                      <span>Project</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </TableHead>
                  <TableHead className="py-3.5 px-4 font-semibold text-slate-600 dark:text-slate-400 text-right min-w-[90px] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('tags')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-200 transition cursor-pointer ml-auto"
                    >
                      <span>Biến</span>
                      <ArrowUpDown size={12} />
                    </button>
                  </TableHead>
                  <TableHead className="py-3.5 px-4 font-semibold text-slate-600 dark:text-slate-400 min-w-[120px] whitespace-nowrap">
                    Trạng thái
                  </TableHead>
                  <TableHead className="py-3.5 px-4 font-semibold text-right text-slate-600 dark:text-slate-400 min-w-[100px] whitespace-nowrap">
                    Thao tác
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedDatasources.map((datasource) => (
                  <TableRow
                    key={datasource.id}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/30"
                  >
                    <TableCell className="py-3 px-4">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white">{datasource.name}</span>
                    </TableCell>
                    <TableCell className="py-3 px-4 whitespace-nowrap">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {CONNECTION_PROTOCOLS[datasource.type.toUpperCase() as ConnectionProtocol]?.label ??
                          datasource.type}
                      </span>
                    </TableCell>
                    <TableCell className="py-3 px-4 max-w-72 truncate font-mono text-xs text-slate-600 dark:text-slate-400">
                      {connectionEndpoint(datasource) ?? '—'}
                    </TableCell>
                    <TableCell className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {datasource.projectCount ?? 0}
                      </span>
                    </TableCell>
                    <TableCell className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {datasource._count?.tags ?? 0}
                      </span>
                    </TableCell>
                    <TableCell className="py-3 px-4 whitespace-nowrap">{statusBadge(datasource)}</TableCell>
                    <TableCell className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setFormState({ datasource })}
                          aria-label={`Sửa kết nối ${datasource.name}`}
                          title="Sửa"
                          className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                        >
                          <Pencil size={14} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setDeleting(datasource)}
                          aria-label={`Xóa kết nối ${datasource.name}`}
                          title="Xóa"
                          className="h-8 w-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:text-rose-300 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {/* Pinned Pagination Footer */}
            {filteredAndSorted.length > 0 && (
              <div className="shrink-0 border-t border-slate-200 bg-slate-50/90 dark:border-slate-800/80 dark:bg-[#09101d]/80 backdrop-blur px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
                <div>
                  {t('pagination.showing', {
                    from: (safePage - 1) * pageSize + 1,
                    to: Math.min(safePage * pageSize, filteredAndSorted.length),
                    total: filteredAndSorted.length,
                    items: 'kết nối',
                  })}
                </div>

                <div className="flex items-center gap-4">
                  <Pagination className="mx-0 w-auto">
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious
                          disabled={safePage <= 1}
                          onClick={() => setPage(safePage - 1)}
                          aria-label={t('pagination.goToPrevious')}
                        />
                      </PaginationItem>

                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                        <PaginationItem key={num}>
                          <PaginationLink isActive={num === safePage} onClick={() => setPage(num)}>
                            {num}
                          </PaginationLink>
                        </PaginationItem>
                      ))}

                      <PaginationItem>
                        <PaginationNext
                          disabled={safePage >= totalPages}
                          onClick={() => setPage(safePage + 1)}
                          aria-label={t('pagination.goToNext')}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>

                  <Select
                    value={String(pageSize)}
                    onValueChange={(val) => {
                      setPageSize(Number(val))
                      setPage(1)
                    }}
                  >
                    <SelectTrigger
                      label={t('pagination.perPageLabel')}
                      labelPlacement="left"
                      className="h-8 w-[76px] text-xs"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="end" className="text-xs">
                      {[10, 20, 50, 100].map((size) => (
                        <SelectItem key={size} value={String(size)}>
                          {size}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <ConnectionFormDialog
        open={Boolean(formState)}
        protocolSelectable
        datasource={formState?.datasource}
        existing={datasources}
        onClose={() => setFormState(null)}
      />
      <DeleteConnectionDialog datasource={deleting} onClose={() => setDeleting(null)} />
    </DashboardLayout>
  )
}
