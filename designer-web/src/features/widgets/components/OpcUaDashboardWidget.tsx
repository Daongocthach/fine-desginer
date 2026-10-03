import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Cpu,
  Database,
  Eye,
  Layers,
  Search,
  Wifi,
  WifiOff,
} from 'lucide-react'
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

type LegacyAreaTab = 'A' | 'B' | 'C'

const LEGACY_AREA_CONFIG: Record<
  LegacyAreaTab,
  { name: string; range: string; count: number; startIdx: number; endIdx: number }
> = {
  A: { name: 'Khu vực A', range: 'Tag0001 – Tag0334', count: 334, startIdx: 0, endIdx: 334 },
  B: { name: 'Khu vực B', range: 'Tag0335 – Tag0667', count: 333, startIdx: 334, endIdx: 667 },
  C: { name: 'Khu vực C', range: 'Tag0668 – Tag1000', count: 333, startIdx: 667, endIdx: 1000 },
}

function getTagGroup(tag: { name: string; address?: string; config?: unknown }): string {
  const cfg = tag.config as Record<string, unknown> | undefined
  if (typeof cfg?.group === 'string' && cfg.group) return cfg.group
  if (typeof cfg?.area === 'string' && cfg.area) return cfg.area
  const match = (tag.address || '').match(/Group(\d+)/i)
  if (match) return `Group${match[1].padStart(3, '0')}`
  return 'Chung'
}

export function OpcUaDashboardWidget({
  widget,
  projectId,
  tagSnapshot: externalSnapshot,
  standaloneProjectId,
  runtime,
}: OpcUaDashboardProps) {
  const effectiveProjectId = standaloneProjectId || projectId || (widget?.config?.projectId as string | undefined)

  // 1. Lấy danh sách metadata của tags
  const { data: projectTags = [], isLoading: isTagsLoading } = useProjectTags(
    effectiveProjectId,
    Boolean(effectiveProjectId),
  )

  // Phát hiện chế độ hiển thị: Legacy 3 tabs (1.000 tags cũ) hay Large-scale / Grouped (50k tags)
  const isLegacy1000Mode = useMemo(() => {
    if (projectTags.length === 0) return true
    if (projectTags.length > 1000) return false
    return projectTags.some((t) => {
      const cfg = t.config as Record<string, unknown> | undefined
      return cfg?.area === 'Khu vực A' || cfg?.area === 'Khu vực B' || cfg?.area === 'Khu vực C'
    })
  }, [projectTags])

  // Danh sách các Group duy nhất (nếu ở chế độ Large-scale)
  const allGroups = useMemo(() => {
    if (isLegacy1000Mode) return []
    const set = new Set<string>()
    for (const tag of projectTags) {
      set.add(getTagGroup(tag))
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  }, [projectTags, isLegacy1000Mode])

  // State lọc và phân trang
  const [legacyTab, setLegacyTab] = useState<LegacyAreaTab>('A')
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL')
  const [search, setSearch] = useState('')
  const [qualityFilter, setQualityFilter] = useState<'ALL' | 'GOOD' | 'BAD_OR_UNCERTAIN'>('ALL')
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'FLOAT' | 'DOUBLE' | 'BOOLEAN' | 'INTEGER' | 'STRING'>('ALL')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [pageInput, setPageInput] = useState('1')

  // Phân bổ tag theo tab hoặc nhóm
  const scopeTags = useMemo(() => {
    if (isLegacy1000Mode) {
      const sorted = [...projectTags].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      const cfg = LEGACY_AREA_CONFIG[legacyTab]
      return sorted.slice(cfg.startIdx, cfg.endIdx)
    }

    if (selectedGroup === 'ALL') {
      return projectTags
    }
    return projectTags.filter((tag) => getTagGroup(tag) === selectedGroup)
  }, [projectTags, isLegacy1000Mode, legacyTab, selectedGroup])

  // Lọc tag theo Search, Data Type, Quality
  const filteredTags = useMemo(() => {
    const q = search.trim().toLowerCase()

    return scopeTags.filter((tag) => {
      // Tìm kiếm theo tên tag, địa chỉ NodeId hoặc nhóm
      if (q) {
        const nameMatch = tag.name.toLowerCase().includes(q)
        const addrMatch = tag.address ? tag.address.toLowerCase().includes(q) : false
        const groupMatch = getTagGroup(tag).toLowerCase().includes(q)
        if (!nameMatch && !addrMatch && !groupMatch) return false
      }

      // Lọc theo kiểu dữ liệu
      if (typeFilter !== 'ALL') {
        const dt = (tag.dataType || '').toUpperCase()
        if (typeFilter === 'FLOAT' && dt !== 'FLOAT' && dt !== 'DOUBLE') return false
        if (typeFilter === 'DOUBLE' && dt !== 'DOUBLE') return false
        if (typeFilter === 'BOOLEAN' && dt !== 'BOOLEAN') return false
        if (typeFilter === 'INTEGER' && dt !== 'INTEGER' && dt !== 'INT32') return false
        if (typeFilter === 'STRING' && dt !== 'STRING') return false
      }

      return true
    })
  }, [scopeTags, search, typeFilter])

  // Phân trang
  const totalPages = Math.max(1, Math.ceil(filteredTags.length / pageSize))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const paginatedTags = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredTags.slice(start, start + pageSize)
  }, [filteredTags, safePage, pageSize])

  // 2. Cơ chế polling / subscription live values
  // TỐI ƯU HIỆU NĂNG:
  // - Nếu <= 1.000 tag: subscribe toàn bộ để đáp ứng benchmark cũ.
  // - Nếu > 1.000 tag (ví dụ 50k tags): CHỈ subscribe các tag đang hiển thị trên trang hiện tại!
  const watchedTagIds = useMemo(() => {
    if (projectTags.length <= 1000) {
      return projectTags.map((t) => t.id)
    }
    return paginatedTags.map((t) => t.id)
  }, [projectTags, paginatedTags])

  const isConsumerRuntime = Boolean(runtime)
  const tagValuesQuery = useTagValues(effectiveProjectId, {
    mode: 'live',
    enabled: !externalSnapshot && Boolean(effectiveProjectId) && watchedTagIds.length > 0,
    consumer: isConsumerRuntime ? 'runtime' : 'designer',
    tagIds: watchedTagIds,
  })

  // Snapshot giá trị
  const rawValues = tagValuesQuery.data?.values
  const tagValues: TagValueSnapshot = useMemo(() => externalSnapshot ?? rawValues ?? {}, [externalSnapshot, rawValues])
  const hasErrors = Boolean(
    tagValuesQuery.isError || (tagValuesQuery.data?.errors && tagValuesQuery.data.errors.length > 0),
  )

  // Theo dõi giá trị thay đổi để nhấp nháy highlight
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
      }, 800)
      return () => {
        clearTimeout(updateTimer)
        clearTimeout(clearTimer)
      }
    }
  }, [tagValues])

  // KPI thống kê
  const kpiStats = useMemo(() => {
    let received = 0
    let goodQuality = 0
    let activeBoolean = 0
    let sumFloat = 0
    let countFloat = 0

    // Tính trên scopeTags hoặc paginatedTags
    const sampleSet = projectTags.length <= 1000 ? scopeTags : paginatedTags

    for (const tag of sampleSet) {
      const reading = tagValues[tag.id]
      if (reading !== undefined && reading.value !== null) {
        received += 1
        const q = String(reading.quality ?? '').toUpperCase()
        if (q === 'GOOD') goodQuality += 1

        if (tag.dataType === 'BOOLEAN' && reading.value === true) {
          activeBoolean += 1
        }
        if ((tag.dataType === 'FLOAT' || tag.dataType === 'DOUBLE') && typeof reading.value === 'number') {
          sumFloat += reading.value
          countFloat += 1
        }
      }
    }

    const avgFloat = countFloat > 0 ? (sumFloat / countFloat).toFixed(1) : '--'
    const qualityRate = received > 0 ? Math.round((goodQuality / received) * 100) : 100

    return {
      totalAll: projectTags.length,
      scopeTotal: scopeTags.length,
      filteredTotal: filteredTags.length,
      received,
      activeBoolean,
      qualityRate,
      avgFloat,
    }
  }, [projectTags.length, scopeTags, paginatedTags, filteredTags.length, tagValues])

  // Trạng thái kết nối
  const isConnected = Object.keys(tagValues).length > 0
  const isConnecting = (isTagsLoading || tagValuesQuery.isLoading) && !isConnected

  const handlePageChange = (newPage: number) => {
    const clamped = Math.min(Math.max(1, newPage), totalPages)
    setPage(clamped)
    setPageInput(String(clamped))
  }

  const handlePageInputBlurOrEnter = () => {
    const num = parseInt(pageInput, 10)
    if (!isNaN(num)) {
      handlePageChange(num)
    } else {
      setPageInput(String(safePage))
    }
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-slate-950 text-slate-100 font-sans">
      {/* 1. THANH TIÊU ĐỀ & KẾT NỐI (HEADER) */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-900/90 px-6 py-3.5 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30 shadow-inner">
            <Cpu size={22} className="animate-pulse" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white tracking-wide flex items-center gap-2">
              <span>{widget?.config?.title ? String(widget.config.title) : 'Bảng Giám Sát Tags OPC UA'}</span>
              <Badge variant="outline" className="border-cyan-500/40 bg-cyan-950/40 text-cyan-300 font-mono text-xs">
                {projectTags.length.toLocaleString()} Tags
              </Badge>
            </h1>
            <p className="text-xs text-slate-400">FINE Designer Industrial HMI · Tối ưu hiệu năng thời gian thực</p>
          </div>
        </div>

        {/* Trạng thái kết nối & Chỉ số nhanh */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Badge Trạng thái kết nối */}
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 shadow-inner">
            {tagValuesQuery.isError ? (
              <>
                <WifiOff size={14} className="text-rose-400" />
                <span className="text-xs font-medium text-rose-400">Lỗi kết nối</span>
              </>
            ) : isConnected ? (
              <>
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                </span>
                <span className="text-xs font-medium text-emerald-400">OPC UA Sẵn sàng</span>
                {hasErrors && (
                  <span className="ml-1 text-[11px] text-amber-400 font-mono">
                    ({tagValuesQuery.data?.errors?.length ?? 1} lỗi)
                  </span>
                )}
              </>
            ) : isConnecting ? (
              <>
                <Wifi size={14} className="text-amber-400 animate-pulse" />
                <span className="text-xs font-medium text-amber-400">Đang nạp dữ liệu...</span>
              </>
            ) : (
              <>
                <WifiOff size={14} className="text-slate-400" />
                <span className="text-xs font-medium text-slate-400">Chờ đọc</span>
              </>
            )}
          </div>

          {/* Badge Tổng tag */}
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs text-slate-300">
            <Eye size={13} className="text-blue-400" />
            <span>Tổng:</span>
            <strong className="text-white font-mono">{projectTags.length.toLocaleString()}</strong>
          </div>

          {/* Badge Đang xem */}
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs text-slate-300">
            <Layers size={13} className="text-cyan-400" />
            <span>Đang lọc:</span>
            <strong className="text-cyan-300 font-mono">{filteredTags.length.toLocaleString()}</strong>
          </div>

          {/* Badge Đang poll live */}
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs text-slate-300">
            <Activity size={13} className="text-emerald-400" />
            <span>Live poll:</span>
            <strong className="text-emerald-400 font-mono">{watchedTagIds.length} tags</strong>
          </div>
        </div>
      </header>

      {/* 2. THANH ĐIỀU HƯỚNG NHÓM (GROUPS HOẶC TABS) */}
      <nav className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/40 px-6 py-2">
        {isLegacy1000Mode ? (
          // Chế độ 3 tab cũ cho 1.000 tags
          <div className="flex gap-2">
            {(['A', 'B', 'C'] as LegacyAreaTab[]).map((tabKey) => {
              const cfg = LEGACY_AREA_CONFIG[tabKey]
              const isActive = legacyTab === tabKey
              return (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => {
                    setLegacyTab(tabKey)
                    setPage(1)
                  }}
                  className={`flex items-center gap-2 rounded-t-xl px-4 py-2.5 text-xs font-semibold transition-all border-t border-x ${
                    isActive
                      ? 'border-slate-700 bg-slate-950 text-blue-400 shadow-sm'
                      : 'border-transparent text-slate-400 hover:bg-slate-850 hover:text-slate-200'
                  }`}
                >
                  <Layers size={13} className={isActive ? 'text-blue-400' : 'text-slate-500'} />
                  <span>{cfg.name}</span>
                  <span className="text-[11px] font-normal text-slate-500">({cfg.range})</span>
                  <span
                    className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-mono font-bold ${
                      isActive ? 'bg-blue-500/20 text-blue-300' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {cfg.count}
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          // Chế độ Nhóm linh hoạt cho 50.000 tags
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400 flex items-center gap-1.5 font-medium">
              <Layers size={14} className="text-cyan-400" />
              <span>Phân nhóm:</span>
            </span>

            {/* Nút Tất cả */}
            <Button
              type="button"
              variant={selectedGroup === 'ALL' ? 'default' : 'outline'}
              size="sm"
              onClick={() => {
                setSelectedGroup('ALL')
                setPage(1)
              }}
              className={`h-8 rounded-xl text-xs ${
                selectedGroup === 'ALL'
                  ? 'bg-blue-600 text-white font-semibold shadow'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              Tất cả 100 Nhóm ({projectTags.length.toLocaleString()})
            </Button>

            {/* Select chọn nhóm cụ thể */}
            <Select
              value={selectedGroup}
              onValueChange={(val) => {
                setSelectedGroup(val)
                setPage(1)
              }}
            >
              <SelectTrigger className="h-8 w-60 rounded-xl border-slate-700 bg-slate-900 text-xs text-slate-200">
                <SelectValue placeholder="Chọn nhóm cụ thể..." />
              </SelectTrigger>
              <SelectContent className="max-h-72 border-slate-800 bg-slate-900 text-slate-200">
                <SelectItem value="ALL">Tất cả nhóm ({projectTags.length.toLocaleString()} tags)</SelectItem>
                {allGroups.map((grp) => (
                  <SelectItem key={grp} value={grp}>
                    {grp} (500 tags)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Phím tắt nhanh 5 nhóm đầu */}
            <div className="hidden lg:flex items-center gap-1.5 ml-2">
              {allGroups.slice(0, 5).map((grp) => (
                <Button
                  key={grp}
                  type="button"
                  variant={selectedGroup === grp ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={() => {
                    setSelectedGroup(grp)
                    setPage(1)
                  }}
                  className={`h-7 px-2.5 text-[11px] font-mono rounded-lg ${
                    selectedGroup === grp
                      ? 'bg-cyan-950 text-cyan-300 border border-cyan-700/60'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {grp}
                </Button>
              ))}
              {allGroups.length > 5 && (
                <span className="text-[11px] text-slate-500 font-mono">...+{allGroups.length - 5}</span>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Database size={13} className="text-slate-500" />
          <span>Lấy mẫu live trên trang hiển thị</span>
        </div>
      </nav>

      {/* 3. NỘI DUNG CHÍNH (KPI + TOOLBAR + TABLE) */}
      <main className="flex-1 flex flex-col min-h-0 overflow-y-auto p-6 space-y-4">
        {/* KPI Cards */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          <Card className="rounded-xl border-slate-800 bg-slate-900/60 shadow-sm">
            <CardContent className="p-3.5">
              <span className="text-xs font-medium text-slate-400">Tổng tag dự án</span>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-2xl font-bold font-mono text-white">{kpiStats.totalAll.toLocaleString()}</span>
                <Badge variant="outline" className="border-blue-500/30 text-blue-400 text-[10px]">
                  50K TAGS
                </Badge>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-xl border-slate-800 bg-slate-900/60 shadow-sm">
            <CardContent className="p-3.5">
              <span className="text-xs font-medium text-slate-400">Tag đang xem</span>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-2xl font-bold font-mono text-cyan-300">
                  {kpiStats.filteredTotal.toLocaleString()}
                </span>
                <span className="text-xs text-slate-500 font-mono">
                  {Math.round((kpiStats.filteredTotal / (kpiStats.totalAll || 1)) * 100)}%
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-xl border-slate-800 bg-slate-900/60 shadow-sm">
            <CardContent className="p-3.5">
              <span className="text-xs font-medium text-slate-400">Thiết bị BẬT (trang này)</span>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-2xl font-bold font-mono text-emerald-300">{kpiStats.activeBoolean}</span>
                <span className="text-xs text-slate-500">Boolean ON</span>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-xl border-slate-800 bg-slate-900/60 shadow-sm">
            <CardContent className="p-3.5">
              <span className="text-xs font-medium text-slate-400">Tỷ lệ Quality Tốt</span>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-2xl font-bold font-mono text-emerald-400">{kpiStats.qualityRate}%</span>
                <CheckCircle2 size={16} className="text-emerald-500" />
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-xl border-slate-800 bg-slate-900/60 shadow-sm">
            <CardContent className="p-3.5">
              <span className="text-xs font-medium text-slate-400">Giá trị trung bình</span>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-2xl font-bold font-mono text-amber-300">{kpiStats.avgFloat}</span>
                <Activity size={16} className="text-amber-500/70" />
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Thanh công cụ tìm kiếm và bộ lọc */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3">
          <div className="flex flex-1 flex-wrap items-center gap-3 min-w-[280px]">
            {/* Ô tìm kiếm */}
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <Input
                type="text"
                placeholder="Tìm theo tên Tag, NodeId, địa chỉ..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                className="h-9 w-full rounded-xl border-slate-700 bg-slate-950 pl-9 text-xs text-white placeholder:text-slate-500"
              />
            </div>

            {/* Lọc Kiểu dữ liệu */}
            <Select
              value={typeFilter}
              onValueChange={(val) => {
                setTypeFilter(val as typeof typeFilter)
                setPage(1)
              }}
            >
              <SelectTrigger className="h-9 w-40 rounded-xl border-slate-700 bg-slate-950 text-xs text-slate-200">
                <SelectValue placeholder="Kiểu dữ liệu" />
              </SelectTrigger>
              <SelectContent className="border-slate-800 bg-slate-900 text-slate-200">
                <SelectItem value="ALL">Tất cả kiểu</SelectItem>
                <SelectItem value="DOUBLE">Double (Số thực kép)</SelectItem>
                <SelectItem value="FLOAT">Float (Số thực đơn)</SelectItem>
                <SelectItem value="BOOLEAN">Boolean (Bật/Tắt)</SelectItem>
                <SelectItem value="INTEGER">Integer (Số nguyên)</SelectItem>
                <SelectItem value="STRING">String (Chuỗi)</SelectItem>
              </SelectContent>
            </Select>

            {/* Lọc Quality */}
            <Select
              value={qualityFilter}
              onValueChange={(val) => {
                setQualityFilter(val as typeof qualityFilter)
                setPage(1)
              }}
            >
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
            <span className="text-xs text-slate-400">Số dòng/trang:</span>
            <Select
              value={String(pageSize)}
              onValueChange={(val) => {
                setPageSize(Number(val))
                setPage(1)
              }}
            >
              <SelectTrigger className="h-8 w-24 rounded-xl border-slate-700 bg-slate-950 text-xs text-slate-200">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border-slate-800 bg-slate-900 text-slate-200">
                <SelectItem value="25">25 dòng</SelectItem>
                <SelectItem value="50">50 dòng</SelectItem>
                <SelectItem value="100">100 dòng</SelectItem>
                <SelectItem value="250">250 dòng</SelectItem>
                <SelectItem value="500">500 dòng</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* BẢNG DỮ LIỆU HIỂN THỊ TAGS */}
        <div className="flex-1 rounded-xl border border-slate-800 bg-slate-900/40 overflow-hidden shadow-sm">
          <Table className="w-full text-xs">
            <TableHeader className="bg-slate-900/90 border-b border-slate-800 sticky top-0 z-10">
              <TableRow className="border-slate-800 hover:bg-transparent">
                <TableHead className="w-16 text-slate-400 font-semibold text-center">#</TableHead>
                <TableHead className="w-36 text-slate-300 font-semibold">Tên Tag</TableHead>
                <TableHead className="w-64 text-slate-300 font-semibold">Địa chỉ NodeId</TableHead>
                <TableHead className="w-32 text-slate-300 font-semibold">Nhóm</TableHead>
                <TableHead className="w-32 text-slate-300 font-semibold">Kiểu dữ liệu</TableHead>
                <TableHead className="w-40 text-slate-300 font-semibold text-right">Giá trị thời gian thực</TableHead>
                <TableHead className="w-24 text-slate-300 font-semibold">Đơn vị</TableHead>
                <TableHead className="w-28 text-slate-300 font-semibold text-center">Quality</TableHead>
                <TableHead className="w-40 text-slate-300 font-semibold">Thời gian</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-800/60">
              {paginatedTags.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-32 text-center text-slate-500">
                    Không tìm thấy tag phù hợp với bộ lọc hiện tại.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedTags.map((tag, idx) => {
                  const reading = tagValues[tag.id]
                  const hasValue = reading !== undefined && reading.value !== null
                  const isChanged = changedTags.has(tag.id)
                  const qualityStr = reading ? String(reading.quality) : 'Waiting'
                  const isGood = qualityStr.toUpperCase() === 'GOOD'
                  const groupName = getTagGroup(tag)

                  // Format giá trị
                  let formattedValue = '--'
                  if (hasValue) {
                    if (tag.dataType === 'BOOLEAN') {
                      formattedValue = reading.value ? 'BẬT' : 'TẮT'
                    } else if (
                      (tag.dataType === 'FLOAT' || tag.dataType === 'DOUBLE') &&
                      typeof reading.value === 'number'
                    ) {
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

                  const rowNumber = (safePage - 1) * pageSize + idx + 1

                  return (
                    <TableRow
                      key={tag.id}
                      className={`border-slate-800/50 transition-colors ${
                        isChanged ? 'bg-blue-500/15 duration-200' : 'hover:bg-slate-850/60 duration-500'
                      }`}
                    >
                      {/* Số thứ tự */}
                      <TableCell className="font-mono text-center text-slate-500">{rowNumber}</TableCell>

                      {/* Tên Tag */}
                      <TableCell className="font-mono font-bold text-white tracking-wider">
                        <span className="flex items-center gap-1.5">
                          <span>{tag.name}</span>
                          {isChanged && (
                            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-ping inline-block" />
                          )}
                        </span>
                      </TableCell>

                      {/* Địa chỉ NodeId */}
                      <TableCell className="font-mono text-slate-400 truncate max-w-[260px]" title={tag.address}>
                        {tag.address}
                      </TableCell>

                      {/* Nhóm */}
                      <TableCell>
                        <Badge
                          variant="outline"
                          className="text-[10px] font-mono border-slate-700 bg-slate-900/80 text-slate-300"
                        >
                          {groupName}
                        </Badge>
                      </TableCell>

                      {/* Kiểu dữ liệu */}
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className={`text-[10px] font-mono px-2 py-0.5 rounded-md ${
                            tag.dataType === 'DOUBLE' || tag.dataType === 'FLOAT'
                              ? 'bg-blue-950 text-blue-300 border border-blue-800/50'
                              : tag.dataType === 'BOOLEAN'
                                ? 'bg-purple-950 text-purple-300 border border-purple-800/50'
                                : tag.dataType === 'INTEGER' || tag.dataType === 'INT32'
                                  ? 'bg-amber-950 text-amber-300 border border-amber-800/50'
                                  : 'bg-emerald-950 text-emerald-300 border border-emerald-800/50'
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
                            <span className="text-slate-600 font-normal italic">Chờ đọc...</span>
                          )
                        ) : (
                          <span
                            className={
                              hasValue
                                ? isChanged
                                  ? 'text-cyan-300 underline font-extrabold transition-all'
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

                      {/* Thời gian */}
                      <TableCell className="font-mono text-slate-400 text-xs">{formattedTime}</TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* 4. THANH PHÂN TRANG (PAGINATION CONTROLS) */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/80 pt-3 text-xs text-slate-400">
          <div>
            Hiển thị{' '}
            <strong className="text-slate-200">
              {filteredTags.length > 0 ? (safePage - 1) * pageSize + 1 : 0} –{' '}
              {Math.min(safePage * pageSize, filteredTags.length).toLocaleString()}
            </strong>{' '}
            trên tổng số <strong className="text-slate-200">{filteredTags.length.toLocaleString()}</strong> tags
            {filteredTags.length !== projectTags.length && (
              <span> (lọc từ {projectTags.length.toLocaleString()} tags)</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Về trang đầu */}
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              disabled={safePage <= 1}
              onClick={() => handlePageChange(1)}
              title="Trang đầu"
              className="h-8 w-8 rounded-xl border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 disabled:opacity-40"
            >
              <ChevronsLeft size={14} />
            </Button>

            {/* Trang trước */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => handlePageChange(safePage - 1)}
              className="h-8 rounded-xl border-slate-700 bg-slate-900 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
            >
              <ChevronLeft size={14} className="mr-0.5" />
              Trước
            </Button>

            {/* Ô nhập trang */}
            <div className="flex items-center gap-1.5 px-1 font-mono text-slate-300">
              <span>Trang</span>
              <Input
                type="text"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={handlePageInputBlurOrEnter}
                onKeyDown={(e) => e.key === 'Enter' && handlePageInputBlurOrEnter()}
                className="h-7 w-12 text-center rounded-lg border-slate-700 bg-slate-950 font-mono text-xs text-white p-0"
              />
              <span>/ {totalPages.toLocaleString()}</span>
            </div>

            {/* Trang sau */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => handlePageChange(safePage + 1)}
              className="h-8 rounded-xl border-slate-700 bg-slate-900 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
            >
              Sau
              <ChevronRight size={14} className="ml-0.5" />
            </Button>

            {/* Đến trang cuối */}
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              disabled={safePage >= totalPages}
              onClick={() => handlePageChange(totalPages)}
              title="Trang cuối"
              className="h-8 w-8 rounded-xl border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 disabled:opacity-40"
            >
              <ChevronsRight size={14} />
            </Button>
          </div>
        </div>
      </main>
    </div>
  )
}
