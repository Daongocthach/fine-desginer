import { useState, useMemo } from 'react'
import {
  Search,
  Filter,
  List,
  LayoutGrid,
  ArrowUpDown,
  MoreHorizontal,
  ExternalLink,
  Pencil,
  Trash2,
  Copy,
  FileText,
  Layers,
  Flame,
} from 'lucide-react'
import type { Screen, TableViewMode, ScreenStatus } from '../screen.types'
import { formatScreenDate } from '../screen-defaults'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from '@/components/ui/table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

interface ScreenFlatViewProps {
  screens: Screen[]
  selectedScreenId: string | null
  onSelectScreen: (screen: Screen) => void
  onOpenDesigner: (screen: Screen) => void
  onEditScreen: (screen: Screen) => void
  onDeleteScreen: (screen: Screen) => void
  onBulkDelete?: (screenIds: string[]) => void
  onBulkStatusChange?: (screenIds: string[], status: ScreenStatus) => void
  onDuplicateScreen?: (screen: Screen) => void
}

type SortField = 'name' | 'type' | 'status' | 'updatedAt'
type SortOrder = 'asc' | 'desc'

export default function ScreenFlatView({
  screens,
  selectedScreenId,
  onSelectScreen,
  onOpenDesigner,
  onEditScreen,
  onDeleteScreen,
  onBulkDelete,
  onBulkStatusChange,
  onDuplicateScreen,
}: ScreenFlatViewProps) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [typeFilter, setTypeFilter] = useState<string>('ALL')
  const [viewMode, setViewMode] = useState<TableViewMode>('table')
  const [sortField, setSortField] = useState<SortField>('name')
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // Pagination
  const [pageSize, setPageSize] = useState<number>(10)
  const [currentPage, setCurrentPage] = useState<number>(1)

  // Filter and Sort
  const filteredScreens = useMemo(() => {
    const result = screens.filter((s) => {
      const matchStatus = statusFilter === 'ALL' || (s.config?.status || 'ACTIVE').toUpperCase() === statusFilter
      const matchType = typeFilter === 'ALL' || s.type === typeFilter

      const q = search.trim().toLowerCase()
      const matchQuery =
        !q ||
        s.name.toLowerCase().includes(q) ||
        Boolean(s.description && s.description.toLowerCase().includes(q)) ||
        Boolean(s.config?.folder && s.config.folder.toLowerCase().includes(q)) ||
        Boolean(s.config?.createdBy && s.config.createdBy.toLowerCase().includes(q))

      return matchStatus && matchType && matchQuery
    })

    result.sort((a, b) => {
      if (sortField === 'name') {
        return sortOrder === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)
      }
      if (sortField === 'type') {
        return sortOrder === 'asc' ? a.type.localeCompare(b.type) : b.type.localeCompare(a.type)
      }
      if (sortField === 'status') {
        const stA = a.config?.status || 'ACTIVE'
        const stB = b.config?.status || 'ACTIVE'
        return sortOrder === 'asc' ? stA.localeCompare(stB) : stB.localeCompare(stA)
      }
      const timeA = new Date(a.updatedAt || a.createdAt).getTime()
      const timeB = new Date(b.updatedAt || b.createdAt).getTime()
      return sortOrder === 'asc' ? timeA - timeB : timeB - timeA
    })

    return result
  }, [screens, statusFilter, typeFilter, search, sortField, sortOrder])

  // Pagination slice
  const totalPages = Math.max(1, Math.ceil(filteredScreens.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const start = (safePage - 1) * pageSize
  const paginatedScreens = filteredScreens.slice(start, start + pageSize)

  // Toggle selection
  const toggleSelectAll = () => {
    if (selectedIds.size === paginatedScreens.length && paginatedScreens.length > 0) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(paginatedScreens.map((s) => s.id)))
    }
  }

  const toggleSelectOne = (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    const next = new Set(selectedIds)
    if (next.has(id)) {
      next.delete(id)
    } else {
      next.add(id)
    }
    setSelectedIds(next)
  }

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortOrder('asc')
    }
  }

  const isAllSelected = paginatedScreens.length > 0 && selectedIds.size === paginatedScreens.length

  const renderStatusBadge = (status?: string) => {
    const st = (status || 'ACTIVE').toUpperCase()
    if (st === 'WARNING') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 border border-amber-500/30 text-amber-400">
          <span className="w-2 h-2 rounded-full bg-amber-400" />
          Warning
        </span>
      )
    }
    if (st === 'OFFLINE') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/15 border border-rose-500/30 text-rose-400">
          <span className="w-2 h-2 rounded-full bg-rose-500" />
          Offline
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
        <span className="w-2 h-2 rounded-full bg-emerald-400" />
        Active
      </span>
    )
  }

  return (
    <div className="flex flex-col h-full rounded-2xl border border-slate-800/80 bg-[#09101d] shadow-sm overflow-hidden">
      {/* Search and Control Bar */}
      <div className="p-4 border-b border-slate-800/80 bg-[#0b1324] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <h2 className="text-base font-semibold text-white tracking-tight">Screens</h2>
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2 pl-3 border-l border-slate-700/80">
              <span className="text-xs text-slate-300 font-medium">{selectedIds.size} đã chọn</span>
              {onBulkStatusChange && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onBulkStatusChange(Array.from(selectedIds), 'ACTIVE')}
                  className="h-7 text-xs bg-emerald-950/40 text-emerald-300 border-emerald-800/60 hover:bg-emerald-900/60"
                >
                  Đặt Active
                </Button>
              )}
              {onBulkDelete && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onBulkDelete(Array.from(selectedIds))
                    setSelectedIds(new Set())
                  }}
                  className="h-7 text-xs bg-rose-950/40 text-rose-300 border-rose-800/60 hover:bg-rose-900/60"
                >
                  Xóa
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Search Box */}
          <div className="relative w-48 sm:w-56">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
            <Input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setCurrentPage(1)
              }}
              placeholder="Search screens..."
              className="h-8 pl-8 pr-3 text-xs bg-[#080e1a] border-slate-800 hover:border-slate-700 text-slate-200 placeholder:text-slate-500"
            />
          </div>

          {/* Filter Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className={`h-8 gap-1.5 text-xs bg-[#080e1a] border-slate-800 ${
                  statusFilter !== 'ALL' || typeFilter !== 'ALL' ? 'text-blue-400 border-blue-500/50' : 'text-slate-300'
                }`}
              >
                <Filter size={13} />
                <span>Bộ lọc</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 bg-[#0c1628] border-slate-700 text-xs p-2 space-y-2">
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">Trạng thái</div>
                <div className="space-y-0.5">
                  {['ALL', 'ACTIVE', 'WARNING', 'OFFLINE'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`w-full text-left px-2 py-1 rounded text-xs transition ${
                        statusFilter === st
                          ? 'bg-blue-600/30 text-blue-300 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {st === 'ALL' ? 'Tất cả trạng thái' : st}
                    </button>
                  ))}
                </div>
              </div>
              <DropdownMenuSeparator className="bg-slate-700/60" />
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">Loại màn hình</div>
                <div className="space-y-0.5">
                  {['ALL', 'PAGE', 'POPUP'].map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => setTypeFilter(tp)}
                      className={`w-full text-left px-2 py-1 rounded text-xs transition ${
                        typeFilter === tp
                          ? 'bg-blue-600/30 text-blue-300 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tp === 'ALL' ? 'Tất cả loại' : tp}
                    </button>
                  ))}
                </div>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* View Mode Toggle: Table or Grid */}
          <div className="flex items-center bg-[#080e1a] border border-slate-800 rounded-lg p-0.5">
            <Button
              type="button"
              variant={viewMode === 'table' ? 'default' : 'ghost'}
              size="icon"
              onClick={() => setViewMode('table')}
              className="h-7 w-7 text-xs"
              title="Table View"
              aria-label="Table View"
            >
              <List size={14} />
            </Button>
            <Button
              type="button"
              variant={viewMode === 'grid' ? 'default' : 'ghost'}
              size="icon"
              onClick={() => setViewMode('grid')}
              className="h-7 w-7 text-xs"
              title="Grid View"
              aria-label="Grid View"
            >
              <LayoutGrid size={14} />
            </Button>
          </div>
        </div>
      </div>

      {/* Content Area: Table or Grid */}
      <div className="flex-1 overflow-auto min-h-[300px]">
        {filteredScreens.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-slate-400 text-center">
            <FileText size={36} className="text-slate-600 mb-3" />
            <p className="text-sm font-medium text-slate-300">Không tìm thấy màn hình phù hợp</p>
            <p className="text-xs text-slate-500 mt-1">Thử đổi từ khóa tìm kiếm hoặc bỏ chọn các bộ lọc.</p>
          </div>
        ) : viewMode === 'table' ? (
          <Table className="w-full text-left">
            <TableHeader className="sticky top-0 z-10 bg-[#070c16] backdrop-blur border-b border-slate-800">
              <TableRow className="hover:bg-transparent border-slate-800">
                <TableHead className="w-10 py-3 px-3.5">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={toggleSelectAll}
                    className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-blue-500 h-4 w-4 cursor-pointer"
                  />
                </TableHead>
                <TableHead className="w-20 py-3 px-3 text-slate-400 font-semibold text-xs">Preview</TableHead>
                <TableHead className="py-3 px-3 text-slate-400 font-semibold text-xs">
                  <button
                    type="button"
                    onClick={() => handleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-white transition cursor-pointer"
                  >
                    <span>Name</span>
                    <ArrowUpDown size={12} />
                  </button>
                </TableHead>
                <TableHead className="py-3 px-3 text-slate-400 font-semibold text-xs">
                  <button
                    type="button"
                    onClick={() => handleSort('type')}
                    className="inline-flex items-center gap-1 hover:text-white transition cursor-pointer"
                  >
                    <span>Type</span>
                    <ArrowUpDown size={12} />
                  </button>
                </TableHead>
                <TableHead className="py-3 px-3 text-slate-400 font-semibold text-xs">
                  <button
                    type="button"
                    onClick={() => handleSort('status')}
                    className="inline-flex items-center gap-1 hover:text-white transition cursor-pointer"
                  >
                    <span>Status</span>
                    <ArrowUpDown size={12} />
                  </button>
                </TableHead>
                <TableHead className="py-3 px-3 text-slate-400 font-semibold text-xs">
                  <button
                    type="button"
                    onClick={() => handleSort('updatedAt')}
                    className="inline-flex items-center gap-1 hover:text-white transition cursor-pointer"
                  >
                    <span>Last Updated</span>
                    <ArrowUpDown size={12} />
                  </button>
                </TableHead>
                <TableHead className="py-3 px-3 text-right text-slate-400 font-semibold text-xs">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedScreens.map((screen) => {
                const isSelected = selectedScreenId === screen.id
                const isChecked = selectedIds.has(screen.id)
                const dateInfo = formatScreenDate(screen.updatedAt || screen.createdAt)
                const isPopup = screen.type === 'POPUP'
                const createdBy = screen.config?.createdBy || 'Tran Ninh'

                return (
                  <TableRow
                    key={screen.id}
                    onClick={() => onSelectScreen(screen)}
                    className={`cursor-pointer transition-colors border-slate-800/60 ${
                      isSelected ? 'bg-[#112344]/70 hover:bg-[#112344]' : 'hover:bg-slate-800/30'
                    }`}
                  >
                    {/* Checkbox */}
                    <TableCell className="py-2.5 px-3.5" onClick={(e) => toggleSelectOne(screen.id, e)}>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}}
                        className="rounded border-slate-700 bg-slate-800 text-blue-600 focus:ring-blue-500 h-4 w-4 cursor-pointer"
                      />
                    </TableCell>

                    {/* Preview Thumbnail */}
                    <TableCell className="py-2.5 px-3">
                      <div className="w-14 h-9 rounded-md bg-[#080f1a] border border-slate-700/60 overflow-hidden relative flex items-center justify-center shadow-inner">
                        {isPopup ? (
                          <div className="w-full h-full bg-[#18112b] flex items-center justify-center text-purple-400">
                            <Layers size={15} />
                          </div>
                        ) : (
                          <div className="w-full h-full bg-[#0d1b33] flex items-center justify-center text-blue-400">
                            <Flame size={15} className="text-orange-400" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent pointer-events-none" />
                      </div>
                    </TableCell>

                    {/* Name & Subtitle */}
                    <TableCell className="py-2.5 px-3">
                      <div className="min-w-[160px]">
                        <span className="text-xs font-semibold text-white block hover:text-blue-400 transition-colors">
                          {screen.name}
                        </span>
                        <span className="text-[11px] text-slate-400 block truncate max-w-[200px]">
                          {screen.description || 'Chưa có mô tả.'}
                        </span>
                      </div>
                    </TableCell>

                    {/* Type */}
                    <TableCell className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 text-xs text-slate-300 font-medium">
                        {isPopup ? (
                          <>
                            <Layers size={14} className="text-purple-400" />
                            <span>Popup</span>
                          </>
                        ) : (
                          <>
                            <FileText size={14} className="text-blue-400" />
                            <span>Page</span>
                          </>
                        )}
                      </div>
                    </TableCell>

                    {/* Status */}
                    <TableCell className="py-2.5 px-3 whitespace-nowrap">
                      {renderStatusBadge(screen.config?.status)}
                    </TableCell>

                    {/* Last Updated */}
                    <TableCell className="py-2.5 px-3 whitespace-nowrap">
                      <div>
                        <div className="text-xs text-slate-300 font-medium">{dateInfo.date}</div>
                        <div className="text-[11px] text-slate-500">
                          {dateInfo.time} <span className="text-slate-400">by {createdBy}</span>
                        </div>
                      </div>
                    </TableCell>

                    {/* Actions Menu */}
                    <TableCell
                      className="py-2.5 px-3 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-slate-400 hover:text-white"
                            aria-label="Actions"
                          >
                            <MoreHorizontal size={15} />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40 bg-[#0c1628] border-slate-700 text-xs">
                          <DropdownMenuItem
                            onClick={() => onOpenDesigner(screen)}
                            className="cursor-pointer flex items-center gap-2"
                          >
                            <ExternalLink size={13} /> Mở Designer
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => onEditScreen(screen)}
                            className="cursor-pointer flex items-center gap-2"
                          >
                            <Pencil size={13} /> Chỉnh sửa
                          </DropdownMenuItem>
                          {onDuplicateScreen && (
                            <DropdownMenuItem
                              onClick={() => onDuplicateScreen(screen)}
                              className="cursor-pointer flex items-center gap-2"
                            >
                              <Copy size={13} /> Nhân bản
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator className="bg-slate-700/60" />
                          <DropdownMenuItem
                            onClick={() => onDeleteScreen(screen)}
                            className="cursor-pointer flex items-center gap-2 text-rose-400 focus:text-rose-300 focus:bg-rose-950/40"
                          >
                            <Trash2 size={13} /> Xóa màn hình
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        ) : (
          /* Grid View Mode */
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {paginatedScreens.map((screen) => {
              const isSelected = selectedScreenId === screen.id
              const isPopup = screen.type === 'POPUP'
              const dateInfo = formatScreenDate(screen.updatedAt || screen.createdAt)

              return (
                <div
                  key={screen.id}
                  onClick={() => onSelectScreen(screen)}
                  className={`group rounded-xl border p-3.5 flex flex-col justify-between cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-[#112344] border-blue-500 shadow-md ring-1 ring-blue-500/40'
                      : 'bg-[#0b1324] border-slate-800/90 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-12 h-10 rounded-lg bg-[#080f1a] border border-slate-700/60 flex items-center justify-center shrink-0">
                      {isPopup ? (
                        <Layers size={18} className="text-purple-400" />
                      ) : (
                        <Flame size={18} className="text-orange-400" />
                      )}
                    </div>
                    {renderStatusBadge(screen.config?.status)}
                  </div>

                  <div className="mt-3">
                    <h3 className="text-sm font-semibold text-white truncate">{screen.name}</h3>
                    <p className="text-xs text-slate-400 line-clamp-2 mt-0.5 leading-relaxed">
                      {screen.description || 'Chưa có mô tả.'}
                    </p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{screen.config?.folder || 'Main'}</span>
                    <span>{dateInfo.date}</span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Pagination Footer */}
      <div className="p-3 border-t border-slate-800/80 bg-[#070d18] flex items-center justify-between text-xs text-slate-400 shrink-0">
        <div>
          Showing{' '}
          <span className="text-slate-200 font-semibold">
            {filteredScreens.length === 0 ? 0 : (safePage - 1) * pageSize + 1} -{' '}
            {Math.min(safePage * pageSize, filteredScreens.length)}
          </span>{' '}
          of <span className="text-slate-200 font-semibold">{filteredScreens.length}</span> screens
        </div>

        <div className="flex items-center gap-2">
          <div className="w-[110px]">
            <Select value={String(pageSize)} onValueChange={(val) => setPageSize(Number(val))}>
              <SelectTrigger className="h-7 text-xs bg-[#080e1a] border-slate-800">
                <SelectValue placeholder="10 / page" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="5">5 / page</SelectItem>
                <SelectItem value="10">10 / page</SelectItem>
                <SelectItem value="20">20 / page</SelectItem>
                <SelectItem value="50">50 / page</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
    </div>
  )
}
