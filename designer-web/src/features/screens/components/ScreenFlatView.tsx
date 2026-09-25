import { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Search,
  List,
  LayoutGrid,
  ArrowUpDown,
  MoreHorizontal,
  ExternalLink,
  Pencil,
  Trash2,
  Copy,
  FileText,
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
  hideHeaderControls?: boolean
}

type SortField = 'name' | 'updatedAt'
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
  hideHeaderControls = false,
}: ScreenFlatViewProps) {
  const { t } = useTranslation()
  const [internalSearch, setInternalSearch] = useState('')
  const [internalViewMode, setInternalViewMode] = useState<TableViewMode>('table')

  const search = searchTerm !== undefined ? searchTerm : internalSearch
  const viewMode = controlledViewMode !== undefined ? controlledViewMode : internalViewMode

  const [sortField, setSortField] = useState<SortField>('name')
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // Pagination
  const [pageSize, setPageSize] = useState<number>(10)
  const [currentPage, setCurrentPage] = useState<number>(1)

  // Reset page when search changes
  const [prevSearch, setPrevSearch] = useState('')
  if (prevSearch !== search) {
    setPrevSearch(search)
    setCurrentPage(1)
  }

  // Filter and Sort
  const filteredScreens = useMemo(() => {
    const q = search.trim().toLowerCase()
    const result = screens.filter((s) => {
      return !q || s.name.toLowerCase().includes(q) || Boolean(s.description && s.description.toLowerCase().includes(q))
    })

    result.sort((a, b) => {
      if (sortField === 'name') {
        return sortOrder === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)
      }
      const timeA = new Date(a.updatedAt || a.createdAt).getTime()
      const timeB = new Date(b.updatedAt || b.createdAt).getTime()
      return sortOrder === 'asc' ? timeA - timeB : timeB - timeA
    })

    return result
  }, [screens, search, sortField, sortOrder])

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
        embedded
          ? 'bg-transparent'
          : 'rounded-2xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-[#09101d] shadow-sm'
      }`}
    >
      {/* Search and Control Bar */}
      <div className="p-3.5 border-b border-slate-200 bg-slate-50/90 backdrop-blur flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0 dark:border-slate-800/80 dark:bg-[#0b1324]/90">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white tracking-tight">{t('screens.title')}</h2>
          <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 font-mono dark:bg-slate-800 dark:border-slate-700/80 dark:text-slate-400">
            {filteredScreens.length}
          </span>
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2 pl-3 border-l border-slate-200 dark:border-slate-700/80">
              <span className="text-xs text-slate-700 dark:text-slate-300 font-medium">
                {t('projects.batch.selected', { count: selectedIds.size })}
              </span>
              {onBulkDelete && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onBulkDelete(Array.from(selectedIds))
                    setSelectedIds(new Set())
                  }}
                  className="h-7 text-xs bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 hover:text-rose-800 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60 dark:hover:bg-rose-900/60"
                >
                  {t('common.delete')} ({selectedIds.size})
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
                className="h-7 gap-1.5 text-xs bg-primary hover:bg-primary/90 text-white font-medium"
              >
                <Plus size={13} />
                <span>{t('screens.empty.createBtn')}</span>
              </Button>
            </div>
          )
        ) : (
          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Search Box */}
            <div className="relative w-48 sm:w-56">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <Input
                type="text"
                value={search}
                onChange={(e) => {
                  setInternalSearch(e.target.value)
                  setCurrentPage(1)
                }}
                placeholder={t('screens.searchPlaceholder')}
                className="h-8 pl-8 pr-3 text-xs bg-white border-slate-300 hover:border-slate-400 text-slate-900 placeholder:text-slate-400 dark:bg-[#080e1a] dark:border-slate-800 dark:hover:border-slate-700 dark:text-slate-200 dark:placeholder:text-slate-500"
              />
            </div>

            {/* View Mode Toggle: Table or Grid */}
            <div className="flex items-center bg-slate-100 border border-slate-200 rounded-lg p-0.5 dark:bg-[#080e1a] dark:border-slate-800">
              <Button
                type="button"
                variant={viewMode === 'table' ? 'default' : 'ghost'}
                size="icon"
                onClick={() => setInternalViewMode('table')}
                className="h-7 w-7 text-xs"
                title={t('projects.viewTable')}
                aria-label={t('projects.viewTable')}
              >
                <List size={14} />
              </Button>
              <Button
                type="button"
                variant={viewMode === 'grid' ? 'default' : 'ghost'}
                size="icon"
                onClick={() => setInternalViewMode('grid')}
                className="h-7 w-7 text-xs"
                title={t('projects.viewGrid')}
                aria-label={t('projects.viewGrid')}
              >
                <LayoutGrid size={14} />
              </Button>
            </div>

            {onCreateNewScreen && (
              <Button
                type="button"
                size="sm"
                onClick={onCreateNewScreen}
                className="h-7 gap-1.5 text-xs bg-primary hover:bg-primary/90 text-white font-medium shadow-xs"
              >
                <Plus size={13} />
                <span>{t('screens.empty.createBtn')}</span>
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Content Area: Table or Grid */}
      <div className="flex-1 overflow-auto min-h-0">
        {filteredScreens.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-slate-500 dark:text-slate-400 text-center">
            <FileText size={36} className="text-slate-400 dark:text-slate-600 mb-3" />
            <p className="text-sm font-medium text-slate-900 dark:text-slate-300">{t('screens.empty.title')}</p>
            <p className="text-xs text-slate-500 mt-1">{t('screens.empty.desc')}</p>
            {onCreateNewScreen && (
              <Button
                type="button"
                size="sm"
                onClick={onCreateNewScreen}
                className="mt-4 gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white font-medium shadow-xs"
              >
                <Plus size={14} />
                <span>{t('screens.empty.createBtn')}</span>
              </Button>
            )}
          </div>
        ) : viewMode === 'table' ? (
          <Table className="w-full text-left">
            <TableHeader className="sticky top-0 z-10 bg-slate-50 backdrop-blur border-b border-slate-200 dark:bg-[#070c16] dark:border-slate-800">
              <TableRow className="hover:bg-transparent border-slate-200 dark:border-slate-800">
                <TableHead className="w-10 py-3 px-3.5">
                  <Checkbox
                    checked={isAllSelected ? true : isSomeSelected ? 'indeterminate' : false}
                    onCheckedChange={toggleSelectAll}
                    aria-label={t('screens.selectAllAria')}
                  />
                </TableHead>
                <TableHead className="w-20 py-3 px-3 text-slate-500 dark:text-slate-400 font-semibold text-xs">
                  {t('screens.columns.preview')}
                </TableHead>
                <TableHead className="py-3 px-3 text-slate-500 dark:text-slate-400 font-semibold text-xs">
                  <button
                    type="button"
                    onClick={() => handleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                  >
                    <span>{t('screens.columns.name')}</span>
                    <ArrowUpDown size={12} />
                  </button>
                </TableHead>
                <TableHead className="py-3 px-3 text-slate-500 dark:text-slate-400 font-semibold text-xs">
                  {t('screens.columns.resolution')}
                </TableHead>
                <TableHead className="py-3 px-3 text-slate-500 dark:text-slate-400 font-semibold text-xs">
                  <button
                    type="button"
                    onClick={() => handleSort('updatedAt')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                  >
                    <span>{t('screens.columns.lastUpdated')}</span>
                    <ArrowUpDown size={12} />
                  </button>
                </TableHead>
                <TableHead className="py-3 px-3 text-right text-slate-500 dark:text-slate-400 font-semibold text-xs">
                  {t('screens.columns.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedScreens.map((screen) => {
                const isSelected = selectedScreenId === screen.id
                const isChecked = selectedIds.has(screen.id)
                const dateInfo = formatScreenDate(screen.updatedAt || screen.createdAt)

                return (
                  <TableRow
                    key={screen.id}
                    onClick={() => onSelectScreen(screen)}
                    className={`cursor-pointer transition-colors border-slate-200 dark:border-slate-800/60 ${
                      isSelected
                        ? 'bg-blue-50/80 hover:bg-blue-50 dark:bg-[#112344]/70 dark:hover:bg-[#112344]'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                    }`}
                  >
                    {/* Checkbox */}
                    <TableCell className="py-2.5 px-3.5" onClick={(e) => toggleSelectOne(screen.id, e)}>
                      <Checkbox
                        checked={isChecked}
                        onCheckedChange={() => toggleSelectOne(screen.id)}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={t('screens.selectOneAria', { name: screen.name })}
                      />
                    </TableCell>

                    {/* Preview Thumbnail */}
                    <TableCell className="py-2.5 px-3">
                      <div className="w-14 h-9 rounded-md bg-slate-100 border border-slate-200 overflow-hidden relative flex items-center justify-center shadow-inner dark:bg-[#080f1a] dark:border-slate-700/60">
                        <div className="w-full h-full bg-blue-50 flex items-center justify-center text-blue-500 dark:bg-[#0d1b33] dark:text-blue-400">
                          <Flame size={15} className="text-orange-500 dark:text-orange-400" />
                        </div>
                        <div className="absolute inset-0 bg-gradient-to-t from-black/15 to-transparent pointer-events-none dark:from-black/40" />
                      </div>
                    </TableCell>

                    {/* Name & Subtitle */}
                    <TableCell className="py-2.5 px-3">
                      <div className="min-w-[160px]">
                        <span className="text-xs font-semibold text-slate-900 hover:text-blue-600 transition-colors dark:text-white dark:hover:text-blue-400">
                          {screen.name}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate max-w-[200px]">
                          {screen.description || t('screens.noDescription')}
                        </span>
                      </div>
                    </TableCell>

                    {/* Resolution */}
                    <TableCell className="py-2.5 px-3 whitespace-nowrap text-xs text-slate-600 font-mono dark:text-slate-300">
                      {screen.width} × {screen.height}
                    </TableCell>

                    {/* Last Updated */}
                    <TableCell className="py-2.5 px-3 whitespace-nowrap">
                      <div>
                        <div className="text-xs text-slate-700 font-medium dark:text-slate-300">{dateInfo.date}</div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500">{dateInfo.time}</div>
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
                            className="h-7 w-7 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                            aria-label={t('screens.columns.actions')}
                          >
                            <MoreHorizontal size={15} />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          className="w-44 bg-white border-slate-200 text-slate-800 dark:bg-[#0c1628] dark:border-slate-700 dark:text-slate-200 text-xs shadow-md"
                        >
                          <DropdownMenuItem
                            onClick={() => onOpenDesigner(screen)}
                            className="cursor-pointer flex items-center gap-2"
                          >
                            <ExternalLink size={13} /> {t('screens.actions.openDesigner')}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => onEditScreen(screen)}
                            className="cursor-pointer flex items-center gap-2"
                          >
                            <Pencil size={13} /> {t('screens.actions.edit')}
                          </DropdownMenuItem>
                          {onDuplicateScreen && (
                            <DropdownMenuItem
                              onClick={() => onDuplicateScreen(screen)}
                              className="cursor-pointer flex items-center gap-2"
                            >
                              <Copy size={13} /> {t('screens.actions.duplicate')}
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator className="bg-slate-200 dark:bg-slate-700/60" />
                          <DropdownMenuItem
                            onClick={() => onDeleteScreen(screen)}
                            className="cursor-pointer flex items-center gap-2 text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:focus:text-rose-300 dark:focus:bg-rose-950/40"
                          >
                            <Trash2 size={13} className="text-rose-600 dark:text-rose-400" />{' '}
                            {t('screens.actions.delete')}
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
                className="group rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-500/60 p-4 flex flex-col items-center justify-center text-center transition-all bg-slate-50/50 hover:bg-blue-50/20 min-h-[140px] cursor-pointer dark:border-slate-800/90 dark:bg-[#0b1324]/40 dark:hover:bg-blue-500/5"
              >
                <div className="w-10 h-10 rounded-xl bg-slate-100 group-hover:bg-blue-100 border border-slate-200 group-hover:border-blue-300 flex items-center justify-center text-slate-500 group-hover:text-blue-600 mb-2.5 transition dark:bg-slate-800/80 dark:border-slate-700/60 dark:text-slate-400 dark:group-hover:bg-blue-600/20 dark:group-hover:border-blue-500/40 dark:group-hover:text-blue-400">
                  <Plus size={20} />
                </div>
                <span className="text-xs font-semibold text-slate-700 group-hover:text-blue-600 transition dark:text-slate-300 dark:group-hover:text-blue-400">
                  {t('screens.empty.createBtn')}
                </span>
                <span className="text-[11px] text-slate-500 mt-0.5">{t('screens.empty.desc')}</span>
              </button>
            )}
            {paginatedScreens.map((screen) => {
              const isSelected = selectedScreenId === screen.id
              const dateInfo = formatScreenDate(screen.updatedAt || screen.createdAt)

              return (
                <div
                  key={screen.id}
                  onClick={() => onSelectScreen(screen)}
                  className={`group rounded-xl border p-3.5 flex flex-col justify-between cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-blue-50/60 border-blue-500 shadow-xs ring-1 ring-blue-500/30 dark:bg-[#112344] dark:border-blue-500 dark:shadow-md dark:ring-blue-500/40'
                      : 'bg-white border-slate-200 hover:border-slate-300 shadow-xs dark:bg-[#0b1324] dark:border-slate-800/90 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-12 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 dark:bg-[#080f1a] dark:border-slate-700/60">
                      <Flame size={18} className="text-orange-500 dark:text-orange-400" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-500 font-mono dark:text-slate-400">
                        {screen.width}×{screen.height}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{screen.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5 leading-relaxed">
                      {screen.description || t('screens.noDescription')}
                    </p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
                    <span>{screen.type === 'POPUP' ? t('screens.popupType') : t('screens.screenType')}</span>
                    <span>{dateInfo.date}</span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Pagination Footer */}
      <div className="p-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 shrink-0 dark:border-slate-800/80 dark:bg-[#070d18] dark:text-slate-400">
        <div>
          {t('pagination.showing')}{' '}
          <span className="text-slate-800 dark:text-slate-200 font-semibold">
            {filteredScreens.length === 0 ? 0 : (safePage - 1) * pageSize + 1} -{' '}
            {Math.min(safePage * pageSize, filteredScreens.length)}
          </span>{' '}
          {t('pagination.of')}{' '}
          <span className="text-slate-800 dark:text-slate-200 font-semibold">{filteredScreens.length}</span>{' '}
          {t('screens.title').toLowerCase()}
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

          <div className="w-[115px]">
            <Select
              value={String(pageSize)}
              onValueChange={(val) => {
                setPageSize(Number(val))
                setCurrentPage(1)
              }}
            >
              <SelectTrigger className="h-8 text-[11px] bg-white border-slate-300 text-slate-800 dark:bg-[#080e1a] dark:border-slate-800 dark:text-slate-200">
                <SelectValue placeholder={t('pagination.rowsPerPage', { count: 10 })} />
              </SelectTrigger>
              <SelectContent
                align="end"
                className="bg-white border-slate-200 text-slate-800 dark:bg-[#0c1628] dark:border-slate-700 dark:text-slate-200 text-[11px]"
              >
                <SelectItem value="5">{t('pagination.rowsPerPage', { count: 5 })}</SelectItem>
                <SelectItem value="10">{t('pagination.rowsPerPage', { count: 10 })}</SelectItem>
                <SelectItem value="20">{t('pagination.rowsPerPage', { count: 20 })}</SelectItem>
                <SelectItem value="50">{t('pagination.rowsPerPage', { count: 50 })}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
    </div>
  )
}
