import { useEffect, useMemo, useRef, useState } from 'react'
import { Activity, AlertTriangle, CheckCircle2, Cpu, Database, Eye, Layers, Search, Wifi, WifiOff } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Card, CardContent } from '@/common/components/ui/card'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { useProjectTags } from '@/features/tags/hooks'
import { useTagValues } from '@/features/tags/hooks/useTagValues'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { WidgetComponentProps } from '../types'

interface OpcUaDashboardProps extends Partial<WidgetComponentProps> {
  standaloneProjectId?: string
}

type AreaTab = 'A' | 'B' | 'C'

const AREA_CONFIG: Record<AreaTab, { name: string; range: string; count: number; startIdx: number; endIdx: number }> = {
  A: { name: 'Khu vực A', range: 'Tag0001 – Tag0334', count: 334, startIdx: 0, endIdx: 334 },
  B: { name: 'Khu vực B', range: 'Tag0335 – Tag0667', count: 333, startIdx: 334, endIdx: 667 },
  C: { name: 'Khu vực C', range: 'Tag0668 – Tag1000', count: 333, startIdx: 667, endIdx: 1000 },
}

export function OpcUaDashboardWidget({
  widget,
  projectId,
  tagSnapshot: externalSnapshot,
  standaloneProjectId,
  runtime,
}: OpcUaDashboardProps) {
  const effectiveProjectId = standaloneProjectId || projectId || (widget?.config?.projectId as string | undefined)

  // 1. Lấy danh sách metadata của 1.000 tag
  const { data: projectTags = [], isLoading: isTagsLoading } = useProjectTags(
    effectiveProjectId,
    Boolean(effectiveProjectId),
  )

  // Danh sách 1.000 tag ID ổn định
  const allTagIds = useMemo(() => projectTags.map((t) => t.id), [projectTags])

  // 2. Cơ chế polling duy nhất cho toàn bộ 1.000 tag (dùng chung cho cả 3 tab)
  const isConsumerRuntime = Boolean(runtime)
  const tagValuesQuery = useTagValues(effectiveProjectId, {
    mode: 'live',
    enabled: !externalSnapshot && Boolean(effectiveProjectId) && allTagIds.length > 0,
    consumer: isConsumerRuntime ? 'runtime' : 'designer',
    tagIds: allTagIds,
  })

  // Ưu tiên snapshot truyền từ canvas Preview/Runtime, nếu không có thì lấy từ query độc lập
  const rawValues = tagValuesQuery.data?.values
  const tagValues: TagValueSnapshot = useMemo(() => externalSnapshot ?? rawValues ?? {}, [externalSnapshot, rawValues])
  const hasErrors = Boolean(
    tagValuesQuery.isError || (tagValuesQuery.data?.errors && tagValuesQuery.data.errors.length > 0),
  )

  // 3. Quản lý State của Dashboard
  const [activeTab, setActiveTab] = useState<AreaTab>('A')
  const [search, setSearch] = useState('')
  const [qualityFilter, setQualityFilter] = useState<'ALL' | 'GOOD' | 'BAD_OR_UNCERTAIN'>('ALL')
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'FLOAT' | 'BOOLEAN' | 'INTEGER'>('ALL')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)

  const handleTabChange = (tab: AreaTab) => {
    setActiveTab(tab)
    setPage(1)
  }
  const handleSearchChange = (val: string) => {
    setSearch(val)
    setPage(1)
  }
  const handleTypeChange = (val: typeof typeFilter) => {
    setTypeFilter(val)
    setPage(1)
  }
  const handleQualityChange = (val: typeof qualityFilter) => {
    setQualityFilter(val)
    setPage(1)
  }
  const handlePageSizeChange = (val: number) => {
    setPageSize(val)
    setPage(1)
  }

  // 4. Theo dõi sự thay đổi giá trị để tạo hiệu ứng Highlight nhẹ (không nhấp nháy chói)
  const prevValuesRef = useRef<Record<string, unknown>>({})
  const [changedTags, setChangedTags] = useState<Set<string>>(new Set())

  useEffect(() => {
    const prev = prevValuesRef.current
    const changed = new Set<string>()

    for (const [tagId, reading] of Object.entries(tagValues)) {
      if (tagId in prev && prev[tagId] !== reading.value) {
        changed.add(tagId)
      }
      prev[tagId] = reading.value
    }

    if (changed.size > 0) {
      const updateTimer = setTimeout(() => {
        setChangedTags(changed)
      }, 0)
      const clearTimer = setTimeout(() => {
        setChangedTags(new Set())
      }, 900)
      return () => {
        clearTimeout(updateTimer)
        clearTimeout(clearTimer)
      }
    }
  }, [tagValues])

  // 5. Thống kê toàn cục trên thanh Header (1.000 tags)
  const globalStats = useMemo(() => {
    let receivedCount = 0
    let badQualityCount = 0

    for (const tag of projectTags) {
      const reading = tagValues[tag.id]
      if (reading !== undefined && reading.value !== null) {
        receivedCount += 1
        const q = String(reading.quality ?? '').toUpperCase()
        if (q !== 'GOOD') {
          badQualityCount += 1
        }
      }
    }

    return {
      total: projectTags.length || 1000,
      receivedCount,
      badQualityCount,
    }
  }, [projectTags, tagValues])

  // 6. Phân bổ tag theo 3 khu vực không trùng nhau
  const areaTags = useMemo(() => {
    const sorted = [...projectTags].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    return {
      A: sorted.slice(AREA_CONFIG.A.startIdx, AREA_CONFIG.A.endIdx),
      B: sorted.slice(AREA_CONFIG.B.startIdx, AREA_CONFIG.B.endIdx),
      C: sorted.slice(AREA_CONFIG.C.startIdx, AREA_CONFIG.C.endIdx),
    }
  }, [projectTags])

  const currentAreaTags = areaTags[activeTab]

  // 7. Thống kê KPI riêng cho Tab hiện tại
  const tabKPIs = useMemo(() => {
    let received = 0
    let activeBoolean = 0
    let goodQuality = 0
    let sumFloat = 0
    let countFloat = 0

    for (const tag of currentAreaTags) {
      const reading = tagValues[tag.id]
      if (reading !== undefined && reading.value !== null) {
        received += 1
        const q = String(reading.quality ?? '').toUpperCase()
        if (q === 'GOOD') goodQuality += 1

        if (tag.dataType === 'BOOLEAN' && reading.value === true) {
          activeBoolean += 1
        }
        if (tag.dataType === 'FLOAT' && typeof reading.value === 'number') {
          sumFloat += reading.value
          countFloat += 1
        }
      }
    }

    const avgFloat = countFloat > 0 ? (sumFloat / countFloat).toFixed(1) : '--'
    const qualityRate = currentAreaTags.length > 0 ? Math.round((goodQuality / currentAreaTags.length) * 100) : 0

    return {
      total: currentAreaTags.length,
      received,
      activeBoolean,
      qualityRate,
      avgFloat,
    }
  }, [currentAreaTags, tagValues])

  // 8. Lọc và Tìm kiếm trên tab hiện tại (không ảnh hưởng tới 1.000 tag đang polling)
  const filteredTags = useMemo(() => {
    const q = search.trim().toLowerCase()

    return currentAreaTags.filter((tag) => {
      // Tìm kiếm theo tên hoặc địa chỉ NodeId
      if (q && !tag.name.toLowerCase().includes(q) && !tag.address.toLowerCase().includes(q)) {
        return false
      }

      // Lọc theo kiểu dữ liệu
      if (typeFilter !== 'ALL' && tag.dataType !== typeFilter) {
        return false
      }

      // Lọc theo Quality
      if (qualityFilter !== 'ALL') {
        const reading = tagValues[tag.id]
        const tagQ = String(reading?.quality ?? '').toUpperCase()
        if (qualityFilter === 'GOOD' && tagQ !== 'GOOD') return false
        if (qualityFilter === 'BAD_OR_UNCERTAIN' && (tagQ === 'GOOD' || !reading)) return false
      }

      return true
    })
  }, [currentAreaTags, search, typeFilter, qualityFilter, tagValues])

  // Phân trang
  const totalPages = Math.max(1, Math.ceil(filteredTags.length / pageSize))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const paginatedTags = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredTags.slice(start, start + pageSize)
  }, [filteredTags, safePage, pageSize])

  // Trạng thái kết nối
  const isConnected = globalStats.receivedCount > 0
  const isConnecting = (isTagsLoading || tagValuesQuery.isLoading) && !isConnected

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-slate-950 text-slate-100 font-sans">
      {/* 1. THANH ĐẦU TRANG (HEADER BAR) */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-900/90 px-6 py-3.5 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30">
            <Cpu size={20} className="animate-pulse" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white tracking-wide">
              {widget?.config?.title ? String(widget.config.title) : 'OPC UA Live Dashboard - 1000 Tags'}
            </h1>
            <p className="text-xs text-slate-400">FINE Designer HMI Runtime · Chu kỳ lấy mẫu 2.0s</p>
          </div>
        </div>

        {/* Trạng thái kết nối & Chỉ số tổng quan */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Badge Trạng thái kết nối */}
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 shadow-inner">
            {tagValuesQuery.isError ? (
              <>
                <WifiOff size={14} className="text-rose-400" />
                <span className="text-xs font-medium text-rose-400">Lỗi đọc dữ liệu</span>
              </>
            ) : isConnected ? (
              <>
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                </span>
                <span className="text-xs font-medium text-emerald-400">Đã kết nối OPC UA</span>
                {hasErrors && (
                  <span className="ml-1 text-[11px] text-amber-400 font-mono">
                    ({tagValuesQuery.data?.errors?.length ?? 1} lỗi đọc)
                  </span>
                )}
              </>
            ) : isConnecting ? (
              <>
                <Wifi size={14} className="text-amber-400 animate-pulse" />
                <span className="text-xs font-medium text-amber-400">Đang chờ dữ liệu...</span>
              </>
            ) : (
              <>
                <WifiOff size={14} className="text-rose-400" />
                <span className="text-xs font-medium text-rose-400">Mất kết nối</span>
              </>
            )}
          </div>

          {/* Badge Tổng tag đang theo dõi */}
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs text-slate-300">
            <Eye size={13} className="text-blue-400" />
            <span>Theo dõi:</span>
            <strong className="text-white font-mono">{globalStats.total.toLocaleString()}</strong>
          </div>

          {/* Badge Tag có dữ liệu */}
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs text-slate-300">
            <CheckCircle2 size={13} className="text-emerald-400" />
            <span>Có dữ liệu:</span>
            <strong className="text-emerald-400 font-mono">
              {globalStats.receivedCount}/{globalStats.total}
            </strong>
          </div>

          {/* Badge Tag lỗi Quality */}
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs text-slate-300">
            <AlertTriangle size={13} className={globalStats.badQualityCount > 0 ? 'text-rose-400' : 'text-slate-500'} />
            <span>Lỗi Quality:</span>
            <strong
              className={globalStats.badQualityCount > 0 ? 'text-rose-400 font-mono' : 'text-slate-400 font-mono'}
            >
              {globalStats.badQualityCount}
            </strong>
          </div>
        </div>
      </header>

      {/* 2. THANH CHUYỂN TAB 3 KHU VỰC */}
      <nav className="flex items-center justify-between border-b border-slate-800/80 bg-slate-900/40 px-6 pt-2">
        <div className="flex gap-2">
          {(['A', 'B', 'C'] as AreaTab[]).map((tabKey) => {
            const config = AREA_CONFIG[tabKey]
            const isActive = activeTab === tabKey
            return (
              <button
                key={tabKey}
                type="button"
                onClick={() => handleTabChange(tabKey)}
                className={`flex items-center gap-2.5 rounded-t-xl px-5 py-3 text-xs font-semibold transition-all border-t border-x ${
                  isActive
                    ? 'border-slate-700 bg-slate-950 text-blue-400 shadow-sm'
                    : 'border-transparent text-slate-400 hover:bg-slate-850 hover:text-slate-200'
                }`}
              >
                <Layers size={14} className={isActive ? 'text-blue-400' : 'text-slate-500'} />
                <span>{config.name}</span>
                <span className="text-[11px] font-normal text-slate-500">({config.range})</span>
                <span
                  className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-mono font-bold ${
                    isActive ? 'bg-blue-500/20 text-blue-300' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {config.count}
                </span>
              </button>
            )
          })}
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 pb-2">
          <Database size={13} className="text-slate-500" />
          <span>Theo dõi liên tục cả 1.000 tag ở tầng nền</span>
        </div>
      </nav>

      {/* 3. NỘI DUNG CHÍNH CỦA TAB */}
      <main className="flex-1 flex flex-col min-h-0 overflow-y-auto p-6 space-y-5">
        {/* KPI Tổng quan của Khu vực */}
        <section className="grid grid-cols-2 gap-4 md:grid-cols-5">
          <Card className="rounded-xl border-slate-800 bg-slate-900/60 shadow-sm">
            <CardContent className="p-4">
              <span className="text-xs font-medium text-slate-400">Tổng tag khu vực</span>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-2xl font-bold font-mono text-white">{tabKPIs.total}</span>
                <Badge variant="outline" className="border-blue-500/30 text-blue-400 text-[10px]">
                  {AREA_CONFIG[activeTab].name}
                </Badge>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-xl border-slate-800 bg-slate-900/60 shadow-sm">
            <CardContent className="p-4">
              <span className="text-xs font-medium text-slate-400">Tag có dữ liệu sống</span>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-2xl font-bold font-mono text-emerald-400">{tabKPIs.received}</span>
                <span className="text-xs font-mono text-slate-500">
                  {tabKPIs.total > 0 ? Math.round((tabKPIs.received / tabKPIs.total) * 100) : 0}%
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-xl border-slate-800 bg-slate-900/60 shadow-sm">
            <CardContent className="p-4">
              <span className="text-xs font-medium text-slate-400">Thiết bị đang BẬT</span>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-2xl font-bold font-mono text-emerald-300">{tabKPIs.activeBoolean}</span>
                <span className="text-xs text-slate-500">Boolean ON</span>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-xl border-slate-800 bg-slate-900/60 shadow-sm">
            <CardContent className="p-4">
              <span className="text-xs font-medium text-slate-400">Tỷ lệ Quality Tốt</span>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-2xl font-bold font-mono text-emerald-400">{tabKPIs.qualityRate}%</span>
                <CheckCircle2 size={16} className="text-emerald-500" />
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-xl border-slate-800 bg-slate-900/60 shadow-sm">
            <CardContent className="p-4">
              <span className="text-xs font-medium text-slate-400">Giá trị số trung bình</span>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-2xl font-bold font-mono text-amber-300">{tabKPIs.avgFloat}</span>
                <Activity size={16} className="text-amber-500/70" />
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Thanh công cụ tìm kiếm và lọc */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3">
          <div className="flex flex-1 flex-wrap items-center gap-3 min-w-[280px]">
            {/* Ô tìm kiếm */}
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <Input
                type="text"
                placeholder="Tìm tên tag hoặc NodeId..."
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="h-9 w-full rounded-xl border-slate-700 bg-slate-950 pl-9 text-xs text-white placeholder:text-slate-500"
              />
            </div>

            {/* Lọc Kiểu dữ liệu */}
            <Select value={typeFilter} onValueChange={(val) => handleTypeChange(val as typeof typeFilter)}>
              <SelectTrigger className="h-9 w-36 rounded-xl border-slate-700 bg-slate-950 text-xs text-slate-200">
                <SelectValue placeholder="Kiểu dữ liệu" />
              </SelectTrigger>
              <SelectContent className="border-slate-800 bg-slate-900 text-slate-200">
                <SelectItem value="ALL">Tất cả kiểu</SelectItem>
                <SelectItem value="FLOAT">Số thực (Float)</SelectItem>
                <SelectItem value="BOOLEAN">Boolean (Bật/Tắt)</SelectItem>
                <SelectItem value="INTEGER">Số nguyên (Int)</SelectItem>
              </SelectContent>
            </Select>

            {/* Lọc Quality */}
            <Select value={qualityFilter} onValueChange={(val) => handleQualityChange(val as typeof qualityFilter)}>
              <SelectTrigger className="h-9 w-36 rounded-xl border-slate-700 bg-slate-950 text-xs text-slate-200">
                <SelectValue placeholder="Quality" />
              </SelectTrigger>
              <SelectContent className="border-slate-800 bg-slate-900 text-slate-200">
                <SelectItem value="ALL">Mọi Quality</SelectItem>
                <SelectItem value="GOOD">Chỉ Good</SelectItem>
                <SelectItem value="BAD_OR_UNCERTAIN">Lỗi / Chờ</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Chọn số dòng mỗi trang */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">Hiển thị:</span>
            <Select value={String(pageSize)} onValueChange={(val) => handlePageSizeChange(Number(val))}>
              <SelectTrigger className="h-8 w-20 rounded-xl border-slate-700 bg-slate-950 text-xs text-slate-200">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border-slate-800 bg-slate-900 text-slate-200">
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
                <SelectItem value="100">100</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Bảng dữ liệu cập nhật liên tục */}
        <div className="flex-1 rounded-xl border border-slate-800 bg-slate-900/40 overflow-hidden shadow-sm">
          <Table className="w-full text-xs">
            <TableHeader className="bg-slate-900/90 border-b border-slate-800 sticky top-0 z-10">
              <TableRow className="border-slate-800 hover:bg-transparent">
                <TableHead className="w-28 text-slate-300 font-semibold">Tên Tag</TableHead>
                <TableHead className="w-48 text-slate-300 font-semibold">Địa chỉ NodeId</TableHead>
                <TableHead className="w-40 text-slate-300 font-semibold">Kiểu dữ liệu</TableHead>
                <TableHead className="w-36 text-slate-300 font-semibold text-right">Giá trị hiển thị</TableHead>
                <TableHead className="w-20 text-slate-300 font-semibold">Đơn vị</TableHead>
                <TableHead className="w-28 text-slate-300 font-semibold text-center">Quality</TableHead>
                <TableHead className="w-44 text-slate-300 font-semibold">Thời gian dữ liệu</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-800/60">
              {paginatedTags.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center text-slate-500">
                    Không tìm thấy tag phù hợp với bộ lọc trong {AREA_CONFIG[activeTab].name}.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedTags.map((tag) => {
                  const reading = tagValues[tag.id]
                  const hasValue = reading !== undefined && reading.value !== null
                  const isChanged = changedTags.has(tag.id)
                  const qualityStr = reading ? String(reading.quality) : 'Waiting'
                  const isGood = qualityStr.toUpperCase() === 'GOOD'

                  // Format giá trị
                  let formattedValue = '--'
                  if (hasValue) {
                    if (tag.dataType === 'BOOLEAN') {
                      formattedValue = reading.value ? 'BẬT' : 'TẮT'
                    } else if (tag.dataType === 'FLOAT' && typeof reading.value === 'number') {
                      formattedValue = reading.value.toFixed(2)
                    } else if (typeof reading.value === 'number') {
                      formattedValue = reading.value.toLocaleString()
                    } else {
                      formattedValue = String(reading.value)
                    }
                  }

                  // Format timestamp
                  let formattedTime = '--'
                  if (reading?.timestamp) {
                    try {
                      const d = new Date(reading.timestamp)
                      formattedTime =
                        d.toLocaleTimeString('vi-VN', {
                          hour12: false,
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        }) +
                        '.' +
                        String(d.getMilliseconds()).padStart(3, '0')
                    } catch {
                      formattedTime = reading.timestamp
                    }
                  }

                  return (
                    <TableRow
                      key={tag.id}
                      className={`border-slate-800/50 transition-colors ${
                        isChanged ? 'bg-blue-500/15 duration-200' : 'hover:bg-slate-850/60 duration-500'
                      }`}
                    >
                      {/* Tên Tag */}
                      <TableCell className="font-mono font-bold text-white tracking-wider">{tag.name}</TableCell>

                      {/* Địa chỉ NodeId */}
                      <TableCell className="font-mono text-slate-400 truncate max-w-[200px]" title={tag.address}>
                        {tag.address}
                      </TableCell>

                      {/* Kiểu dữ liệu */}
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className={`text-[10px] font-mono px-2 py-0.5 rounded-md ${
                            tag.dataType === 'FLOAT'
                              ? 'bg-blue-950 text-blue-300 border border-blue-800/50'
                              : tag.dataType === 'BOOLEAN'
                                ? 'bg-purple-950 text-purple-300 border border-purple-800/50'
                                : 'bg-amber-950 text-amber-300 border border-amber-800/50'
                          }`}
                        >
                          {tag.dataType}
                        </Badge>
                      </TableCell>

                      {/* Giá trị hiển thị */}
                      <TableCell className="text-right font-mono font-bold text-sm">
                        {tag.dataType === 'BOOLEAN' ? (
                          hasValue ? (
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                reading.value
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                  : 'bg-slate-800 text-slate-400 border border-slate-700'
                              }`}
                            >
                              {formattedValue}
                            </span>
                          ) : (
                            <span className="text-slate-600 font-normal italic">Đang chờ...</span>
                          )
                        ) : (
                          <span
                            className={
                              hasValue
                                ? isChanged
                                  ? 'text-amber-300 underline font-extrabold transition-all'
                                  : 'text-slate-100'
                                : 'text-slate-600 font-normal italic'
                            }
                          >
                            {formattedValue}
                          </span>
                        )}
                      </TableCell>

                      {/* Đơn vị */}
                      <TableCell className="text-slate-400 font-mono text-xs">{tag.unit || '—'}</TableCell>

                      {/* Quality */}
                      <TableCell className="text-center">
                        {hasValue ? (
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              isGood
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                                : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                            }`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${isGood ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                            {qualityStr}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/10 text-amber-400/80 border border-amber-500/20">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
                            Đang chờ
                          </span>
                        )}
                      </TableCell>

                      {/* Thời gian dữ liệu */}
                      <TableCell className="font-mono text-slate-400 text-xs">{formattedTime}</TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* Thanh phân trang */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/80 pt-3 text-xs text-slate-400">
          <div>
            Hiển thị{' '}
            <strong className="text-slate-200">
              {filteredTags.length > 0 ? (safePage - 1) * pageSize + 1 : 0} –{' '}
              {Math.min(safePage * pageSize, filteredTags.length)}
            </strong>{' '}
            trên tổng số <strong className="text-slate-200">{filteredTags.length}</strong> tag
            {filteredTags.length !== currentAreaTags.length && (
              <span>
                {' '}
                (lọc từ {currentAreaTags.length} tag của {AREA_CONFIG[activeTab].name})
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-8 rounded-xl border-slate-700 bg-slate-900 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
            >
              Trang trước
            </Button>
            <span className="px-2 font-mono text-slate-300">
              {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-8 rounded-xl border-slate-700 bg-slate-900 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
            >
              Trang sau
            </Button>
          </div>
        </div>
      </main>
    </div>
  )
}
