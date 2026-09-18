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
  Plus,
} from 'lucide-react'
import type { Screen, TableViewMode } from '../screen.types'
import { formatScreenDate } from '../screen-defaults'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from '@/components/ui/table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination'

interface ScreenFlatViewProps {
  screens: Screen[]
  selectedScreenId: string | null
  onSelectScreen: (screen: Screen) => void
  onOpenDesigner: (screen: Screen) => void
  onEditScreen: (screen: Screen) => void
  onDeleteScreen: (screen: Screen) => void
  onBulkDelete?: (screenIds: string[]) => void
  onDuplicateScreen?: (screen: Screen) => void
  onCreateNewScreen?: () => void
  embedded?: boolean
  viewMode?: TableViewMode
  searchTerm?: string
  filterType?: string
  hideHeaderControls?: boolean
}

type SortField = 'name' | 'type' | 'updatedAt'
type SortOrder = 'asc' | 'desc'

export default function ScreenFlatView({
  screens,
  selectedScreenId,
  onSelectScreen,
  onOpenDesigner,
  onEditScreen,
  onDeleteScreen,
  onBulkDelete,
  onDuplicateScreen,
  onCreateNewScreen,
  embedded = false,
  viewMode: controlledViewMode,
  searchTerm,
  filterType: controlledFilterType,
  hideHeaderControls = false,
}: ScreenFlatViewProps) {
  const [internalSearch, setInternalSearch] = useState('')
  const [internalFilterType, setInternalFilterType] = useState<string>('ALL')
  const [internalViewMode, setInternalViewMode] = useState<TableViewMode>('table')

  const search = searchTerm !== undefined ? searchTerm : internalSearch
  const typeFilter = controlledFilterType !== undefined ? controlledFilterType : internalFilterType
  const viewMode = controlledViewMode !== undefined ? controlledViewMode : internalViewMode

  const [sortField, setSortField] = useState<SortField>('name')
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // Pagination
  const [pageSize, setPageSize] = useState<number>(10)
  const [currentPage, setCurrentPage] = useState<number>(1)

  // Reset page when search or filter changes
  const [prevFilterKey, setPrevFilterKey] = useState('')
  const filterKey = `${search}-${typeFilter}`
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey)
    setCurrentPage(1)
  }

  // Filter and Sort
  const filteredScreens = useMemo(() => {
    const result = screens.filter((s) => {
      const matchType = typeFilter === 'ALL' || s.type === typeFilter

      const q = search.trim().toLowerCase()
      const matchQuery =
        !q ||
        s.name.toLowerCase().includes(q) ||
        Boolean(s.description && s.description.toLowerCase().includes(q)) ||
        Boolean(s.config?.folder && s.config.folder.toLowerCase().includes(q))

      return matchType && matchQuery
    })

    result.sort((a, b) => {
      if (sortField === 'name') {
        return sortOrder === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)
      }
      if (sortField === 'type') {
        return sortOrder === 'asc' ? a.type.localeCompare(b.type) : b.type.localeCompare(a.type)
      }
      const timeA = new Date(a.updatedAt || a.createdAt).getTime()
      const timeB = new Date(b.updatedAt || b.createdAt).getTime()
      return sortOrder === 'asc' ? timeA - timeB : timeB - timeA
    })

    return result
  }, [screens, typeFilter, search, sortField, sortOrder])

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

  const toggleSelectOne = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation()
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
  const isSomeSelected = selectedIds.size > 0 && !isAllSelected

  return (
    <div
      className={`flex flex-col h-full overflow-hidden ${
        embedded ? 'bg-transparent' : 'rounded-2xl border border-slate-800/80 bg-[#09101d] shadow-sm'
      }`}
    >
      {/* Search and Control Bar */}
      <div className="p-3.5 border-b border-slate-800/80 bg-[#0b1324]/90 backdrop-blur flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-semibold text-white tracking-tight">Screens</h2>
          <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700/80 text-slate-400 font-mono">
            {filteredScreens.length}
          </span>
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2 pl-3 border-l border-slate-700/80">
              <span className="text-xs text-slate-300 font-medium">{selectedIds.size} đã chọn</span>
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
                  Xóa ({selectedIds.size})
                </Button>
              )}
            </div>
          )}
        </div>

        {hideHeaderControls ? (
          onCreateNewScreen && (
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <Button
                type="button"
                size="sm"
                onClick={onCreateNewScreen}
                className="h-7 gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white font-medium"
              >
                <Plus size={13} />
                <span>Thêm màn hình</span>
              </Button>
            </div>
          )
        ) : (
          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Search Box */}
            <div className="relative w-48 sm:w-56">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
              />
              <Input
                type="text"
                value={search}
                onChange={(e) => {
                  setInternalSearch(e.target.value)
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
                  className="h-8 gap-1.5 text-xs bg-[#080e1a] border-slate-800 text-slate-300 hover:text-white"
                >
                  <Filter size={13} />
                  <span>Lọc</span>
                  {typeFilter !== 'ALL' && <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 bg-[#0c1628] border-slate-700 p-2 text-xs">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">Loại màn hình</div>
                  <div className="space-y-0.5">
                    {['ALL', 'PAGE', 'POPUP'].map((tp) => (
                      <button
                        key={tp}
                        type="button"
                        onClick={() => setInternalFilterType(tp)}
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
                onClick={() => setInternalViewMode('table')}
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
                onClick={() => setInternalViewMode('grid')}
                className="h-7 w-7 text-xs"
                title="Grid View"
                aria-label="Grid View"
              >
                <LayoutGrid size={14} />
              </Button>
            </div>

            {onCreateNewScreen && (
              <Button
                type="button"
                size="sm"
                onClick={onCreateNewScreen}
                className="h-7 gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white font-medium"
              >
                <Plus size={13} />
                <span>Thêm màn hình</span>
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Content Area: Table or Grid */}
      <div className="flex-1 overflow-auto min-h-0">
        {filteredScreens.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-slate-400 text-center">
            <FileText size={36} className="text-slate-600 mb-3" />
            <p className="text-sm font-medium text-slate-300">Không tìm thấy màn hình phù hợp</p>
            <p className="text-xs text-slate-500 mt-1">Thử đổi từ khóa tìm kiếm hoặc bỏ chọn các bộ lọc.</p>
            {onCreateNewScreen && (
              <Button
                type="button"
                size="sm"
                onClick={onCreateNewScreen}
                className="mt-4 gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white font-medium"
              >
                <Plus size={14} />
                <span>Tạo màn hình mới</span>
              </Button>
            )}
          </div>
        ) : viewMode === 'table' ? (
          <Table className="w-full text-left">
            <TableHeader className="sticky top-0 z-10 bg-[#070c16] backdrop-blur border-b border-slate-800">
              <TableRow className="hover:bg-transparent border-slate-800">
                <TableHead className="w-10 py-3 px-3.5">
                  <Checkbox
                    checked={isAllSelected ? true : isSomeSelected ? 'indeterminate' : false}
                    onCheckedChange={toggleSelectAll}
                    aria-label="Chọn tất cả màn hình"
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
                <TableHead className="py-3 px-3 text-slate-400 font-semibold text-xs">Resolution</TableHead>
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
                const isStartup = screen.isStartup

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
                      <Checkbox
                        checked={isChecked}
                        onCheckedChange={() => toggleSelectOne(screen.id)}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Chọn màn hình ${screen.name}`}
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
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-white hover:text-blue-400 transition-colors">
                            {screen.name}
                          </span>
                          {isStartup && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-500/20 text-blue-400 border border-blue-500/40">
                              Startup
                            </span>
                          )}
                        </div>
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

                    {/* Resolution */}
                    <TableCell className="py-2.5 px-3 whitespace-nowrap text-xs text-slate-300 font-mono">
                      {screen.width} × {screen.height}
                    </TableCell>

                    {/* Last Updated */}
                    <TableCell className="py-2.5 px-3 whitespace-nowrap">
                      <div>
                        <div className="text-xs text-slate-300 font-medium">{dateInfo.date}</div>
                        <div className="text-[11px] text-slate-500">{dateInfo.time}</div>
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
            {onCreateNewScreen && safePage === 1 && (
              <button
                type="button"
                onClick={onCreateNewScreen}
                className="group rounded-xl border-2 border-dashed border-slate-800/90 hover:border-blue-500/60 p-4 flex flex-col items-center justify-center text-center transition-all bg-[#0b1324]/40 hover:bg-blue-500/5 min-h-[140px] cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-slate-800/80 group-hover:bg-blue-600/20 border border-slate-700/60 group-hover:border-blue-500/40 flex items-center justify-center text-slate-400 group-hover:text-blue-400 mb-2.5 transition">
                  <Plus size={20} />
                </div>
                <span className="text-xs font-semibold text-slate-300 group-hover:text-blue-400 transition">
                  Tạo màn hình mới
                </span>
                <span className="text-[11px] text-slate-500 mt-0.5">Thêm trang hoặc popup mới</span>
              </button>
            )}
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
                    <div className="flex items-center gap-1.5">
                      {screen.isStartup && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-500/20 text-blue-400 border border-blue-500/40">
                          Startup
                        </span>
                      )}
                      <span className="text-[11px] text-slate-400 font-mono">
                        {screen.width}×{screen.height}
                      </span>
                    </div>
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
      <div className="p-3 border-t border-slate-800/80 bg-[#070d18] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 shrink-0">
        <div>
          Showing{' '}
          <span className="text-slate-200 font-semibold">
            {filteredScreens.length === 0 ? 0 : (safePage - 1) * pageSize + 1} -{' '}
            {Math.min(safePage * pageSize, filteredScreens.length)}
          </span>{' '}
          of <span className="text-slate-200 font-semibold">{filteredScreens.length}</span> screens
        </div>

        <div className="flex items-center gap-3">
          <Pagination className="mx-0 w-auto">
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                />
              </PaginationItem>

              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((p) => {
                  if (totalPages <= 5) return true
                  if (p === 1 || p === totalPages) return true
                  return Math.abs(p - safePage) <= 1
                })
                .map((num, idx, arr) => {
                  const prev = arr[idx - 1]
                  const showEllipsisBefore = prev && num - prev > 1

                  return (
                    <span key={num} className="flex items-center">
                      {showEllipsisBefore && <PaginationEllipsis />}
                      <PaginationItem>
                        <PaginationLink isActive={num === safePage} onClick={() => setCurrentPage(num)}>
                          {num}
                        </PaginationLink>
                      </PaginationItem>
                    </span>
                  )
                })}

              <PaginationItem>
                <PaginationNext
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>

          <div className="w-[105px]">
            <Select
              value={String(pageSize)}
              onValueChange={(val) => {
                setPageSize(Number(val))
                setCurrentPage(1)
              }}
            >
              <SelectTrigger className="h-8 text-xs bg-[#080e1a] border-slate-800">
                <SelectValue placeholder="10 / page" />
              </SelectTrigger>
              <SelectContent align="end" className="bg-[#0c1628] border-slate-700 text-xs">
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
