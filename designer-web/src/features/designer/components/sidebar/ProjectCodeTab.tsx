import { useMemo, useState } from 'react'
import {
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Cpu,
  FileCode2,
  Play,
  Search,
  Send,
  Sparkles,
  Terminal,
  Timer,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/sonner'
import { cn } from '@/lib/utils'

interface ScriptTemplate {
  id: string
  title: string
  category: 'events' | 'functions' | 'api'
  description: string
  type: string
  icon: typeof Play
  code: string
}

const SCRIPTS: ScriptTemplate[] = [
  {
    id: 'on-startup',
    title: 'onScreenStartup()',
    category: 'events',
    description: 'Chạy một lần khi màn hình thiết kế được nạp vào runtime',
    type: 'Lifecycle',
    icon: Play,
    code: `export function onScreenStartup(context: ScreenContext) {
  // Khởi tạo các giá trị ban đầu
  context.setVariable('systemState', 'RUNNING')
  context.log('Screen initialized successfully')
}`,
  },
  {
    id: 'on-timer',
    title: 'onPeriodicTimer(1000ms)',
    category: 'events',
    description: 'Chu kỳ đồng bộ hoặc tính toán định kỳ theo chu kỳ thời gian',
    type: 'Timer',
    icon: Timer,
    code: `export function onPeriodicTimer(tickCount: number) {
  const pressure = $tag.read('Boiler_Pressure')
  if (pressure > 120) {
    $alarm.trigger('HIGH_PRESSURE', 'Áp suất vượt ngưỡng an toàn!')
  }
}`,
  },
  {
    id: 'write-tag',
    title: 'handleControlWrite()',
    category: 'functions',
    description: 'Hàm gửi lệnh điều khiển xuống thiết bị chấp hành PLC',
    type: 'Control',
    icon: Send,
    code: `export async function handleControlWrite(targetTag: string, val: number | boolean) {
  try {
    await $tag.write(targetTag, val)
    $toast.success('Đã gửi lệnh điều khiển thành công')
  } catch (err) {
    $toast.error('Lỗi khi ghi tag: ' + err.message)
  }
}`,
  },
  {
    id: 'calc-oee',
    title: 'calculateOEE()',
    category: 'functions',
    description: 'Hàm tính toán chỉ số hiệu suất tổng thể OEE dây chuyền',
    type: 'Calculation',
    icon: Calculator,
    code: `export function calculateOEE(availability: number, performance: number, quality: number) {
  const oee = (availability * performance * quality) / 10000
  return Number(oee.toFixed(2))
}`,
  },
  {
    id: 'api-tag-read',
    title: '$tag.read(id)',
    category: 'api',
    description: 'Đọc giá trị hiện tại của Tag từ bộ nhớ đệm runtime',
    type: 'SCADA API',
    icon: Terminal,
    code: `const currentVal = $tag.read('Motor_Speed')`,
  },
  {
    id: 'api-tag-write',
    title: '$tag.write(id, val)',
    category: 'api',
    description: 'Ghi giá trị xuống PLC/Gateway thông qua API',
    type: 'SCADA API',
    icon: Terminal,
    code: `await $tag.write('Motor_Command', true)`,
  },
  {
    id: 'api-navigate',
    title: '$screen.navigate(id)',
    category: 'api',
    description: 'Chuyển đổi giao diện sang màn hình khác',
    type: 'SCADA API',
    icon: Terminal,
    code: `$screen.navigate('screen-overview')`,
  },
  {
    id: 'api-alarm',
    title: '$alarm.trigger(code, msg)',
    category: 'api',
    description: 'Kích hoạt thông báo cảnh báo âm thanh/visual',
    type: 'SCADA API',
    icon: Terminal,
    code: `$alarm.trigger('OVERHEAT_WARN', 'Nhiệt độ buồng đốt vượt mức')`,
  },
  {
    id: 'api-dialog',
    title: '$dialog.open(id, params)',
    category: 'api',
    description: 'Mở cửa sổ popup / popup điều khiển van thiết bị',
    type: 'SCADA API',
    icon: Terminal,
    code: `$dialog.open('ValveControlModal', { valveId: 'V102' })`,
  },
]

export default function ProjectCodeTab() {
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'events' | 'functions' | 'api'>('all')
  const [search, setSearch] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [openCodeIds, setOpenCodeIds] = useState<Set<string>>(new Set())

  const toggleOpenCode = (id: string) => {
    setOpenCodeIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const copyScript = (code: string, id: string, e?: React.MouseEvent) => {
    e?.stopPropagation()
    void navigator.clipboard.writeText(code)
    setCopiedId(id)
    toast.success('Đã sao chép mã kịch bản vào bộ nhớ tạm!')
    setTimeout(() => setCopiedId(null), 2000)
  }

  const filteredScripts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return SCRIPTS.filter((item) => {
      const matchCategory = selectedCategory === 'all' || item.category === selectedCategory
      if (!matchCategory) return false
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q)
      )
    })
  }, [search, selectedCategory])

  return (
    <div className="flex h-full flex-col">
      {/* Header Panel */}
      <div className="flex h-12 items-center justify-between border-b border-slate-200/80 bg-slate-50/50 px-3.5 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <div className="flex items-center gap-2">
          <Code2 size={15} className="text-blue-600 dark:text-blue-400" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white">Scripts & Code</span>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {SCRIPTS.length}
          </span>
        </div>
        <span className="rounded-full bg-slate-200/80 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          TypeScript
        </span>
      </div>

      {/* Filter & Search Bar */}
      <div className="border-b border-slate-200/80 p-2.5 dark:border-slate-800/80">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm kiếm hàm, sự kiện..."
            className="h-8 border-slate-200/90 bg-white pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:border-blue-500 focus-visible:ring-1 focus-visible:ring-blue-500 dark:border-slate-800 dark:bg-[#0c1629] dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Xóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              ✕
            </button>
          )}
        </div>

        {/* Category Filter Pills */}
        <div className="mt-2 flex gap-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={cn(
              'rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors',
              selectedCategory === 'all'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-200/60 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
            )}
          >
            Tất cả
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('events')}
            className={cn(
              'flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors',
              selectedCategory === 'events'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-200/60 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
            )}
          >
            <Cpu size={10} />
            <span>Sự kiện</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('functions')}
            className={cn(
              'flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors',
              selectedCategory === 'functions'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-200/60 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
            )}
          >
            <FileCode2 size={10} />
            <span>Hàm tiện ích</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('api')}
            className={cn(
              'flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors',
              selectedCategory === 'api'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-200/60 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
            )}
          >
            <BookOpen size={10} />
            <span>SCADA API</span>
          </button>
        </div>
      </div>

      {/* Main Content - Compact List */}
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
        {filteredScripts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200/90 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Không tìm thấy kịch bản phù hợp.
          </div>
        ) : (
          filteredScripts.map((script) => {
            const Icon = script.icon
            const isOpen = openCodeIds.has(script.id)
            const isCopied = copiedId === script.id

            return (
              <div
                key={script.id}
                className="group rounded-xl border border-slate-200/80 bg-slate-50/40 transition-all hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800/80 dark:bg-[#0c1527]/40 dark:hover:border-slate-700 dark:hover:bg-[#0f1b32]"
              >
                {/* Compact Row Header */}
                <div
                  onClick={() => toggleOpenCode(script.id)}
                  className="flex cursor-pointer items-center justify-between p-2.5"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-500/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                      <Icon size={12} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="truncate font-mono text-xs font-semibold text-slate-800 dark:text-slate-200"
                          title={script.title}
                        >
                          {script.title}
                        </span>
                        <span className="rounded bg-slate-200/70 px-1 py-0.2 font-mono text-[9px] text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                          {script.type}
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400" title={script.description}>
                        {script.description}
                      </p>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 ml-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={(e) => copyScript(script.code, script.id, e)}
                      className="h-6 w-6 p-0 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                      title="Sao chép mã"
                      aria-label="Sao chép mã"
                    >
                      {isCopied ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                    </Button>
                    <span className="text-slate-400 transition-transform dark:text-slate-500">
                      {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    </span>
                  </div>
                </div>

                {/* Collapsible Code Preview (Collapsed by default, only shows when clicked) */}
                {isOpen && (
                  <div className="border-t border-slate-200/70 bg-slate-100/60 p-2.5 dark:border-slate-800/70 dark:bg-[#060b17]">
                    <div className="flex items-center justify-between pb-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono">Mã nguồn mẫu:</span>
                      <button
                        type="button"
                        onClick={(e) => copyScript(script.code, script.id, e)}
                        className="flex items-center gap-1 text-blue-600 hover:underline dark:text-blue-400"
                      >
                        <Copy size={10} />
                        <span>{isCopied ? 'Đã sao chép' : 'Sao chép'}</span>
                      </button>
                    </div>
                    <div className="overflow-x-auto rounded-md border border-slate-200/90 bg-white p-2 font-mono text-[10px] leading-relaxed text-slate-800 dark:border-slate-800/80 dark:bg-[#03060c] dark:text-slate-200">
                      <pre>{script.code}</pre>
                    </div>
                  </div>
                )}
              </div>
            )
          })
        )}

        {/* Compact Footer Note */}
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/50 p-2.5 text-[11px] text-slate-500 dark:border-slate-800/80 dark:bg-[#0c1527]/30 dark:text-slate-400">
          <Sparkles size={13} className="shrink-0 text-blue-500" />
          <p className="leading-tight">Click vào hàm để sao chép nhanh hoặc mở xem mã mẫu.</p>
        </div>
      </div>
    </div>
  )
}
