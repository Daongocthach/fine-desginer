import { useMemo, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  FileCode,
  FileCode2,
  FileText,
  Globe,
  Search,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/sonner'
import { cn } from '@/lib/utils'

interface CodeFileItem {
  id: string
  name: string
  code: string
}

interface CodeCategoryGroup {
  id: string
  name: string
  icon: typeof FileCode2
  files: CodeFileItem[]
}

const DEFAULT_CODE_GROUPS: CodeCategoryGroup[] = [
  {
    id: 'script',
    name: 'Script',
    icon: Code2,
    files: [
      {
        id: 'script-internal-a',
        name: 'internal-a.js',
        code: `export function onTagChange(tagId, oldValue, newValue) {
  if (tagId === 'Boiler_Temperature' && newValue > 105.0) {
    $alarm.trigger('OVERHEAT_CRITICAL', 'Cảnh báo: Nhiệt độ vượt ngưỡng 105°C!');
    $tag.write('Cooling_Valve_Command', true);
  }
}`,
      },
      {
        id: 'script-internal-b',
        name: 'internal-b.py',
        code: `def process_telemetry_batch(readings):
    avg = sum(readings) / len(readings)
    return {"avg": round(avg, 2), "status": "NORMAL"}`,
      },
      {
        id: 'script-internal-c',
        name: 'internal-c.js',
        code: `export function handleOpenValveModal(valveId) {
  $dialog.open('ValveControlModal', { valveId: valveId });
}`,
      },
    ],
  },
  {
    id: 'html',
    name: 'HTML',
    icon: Globe,
    files: [
      {
        id: 'html-internal-a',
        name: 'internal-a.html',
        code: `<div class="kpi-telemetry-widget">
  <h3>TRẠM BƠM B-101</h3>
  <div data-tag="Pump_Pressure">4.25 Bar</div>
</div>`,
      },
      {
        id: 'html-internal-b',
        name: 'internal-b.html',
        code: `<dialog id="emergency-modal">
  <h2>XÁC NHẬN DỪNG KHẨN CẤP</h2>
  <button onclick="$tag.write('Emergency_Stop', 1)">DỪNG NGAY</button>
</dialog>`,
      },
    ],
  },
  {
    id: 'xml',
    name: 'XML',
    icon: FileText,
    files: [
      {
        id: 'xml-internal-a',
        name: 'internal-a.xml',
        code: `<?xml version="1.0" encoding="UTF-8"?>
<DeviceConfiguration id="DEV-MAIN-GW">
  <Interface type="OPC_UA" port="4840"/>
</DeviceConfiguration>`,
      },
      {
        id: 'xml-internal-b',
        name: 'internal-b.xml',
        code: `<?xml version="1.0" encoding="UTF-8"?>
<AlarmMatrix>
  <Alarm id="ALM_TEMP_HIGH" tag="Boiler_Temperature"/>
</AlarmMatrix>`,
      },
    ],
  },
]

export default function ProjectCodeTab() {
  const [search, setSearch] = useState('')
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})
  const [selectedFileId, setSelectedFileId] = useState<string>('script-internal-a')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }))
  }

  const copyScript = (file: CodeFileItem, e?: React.MouseEvent) => {
    e?.stopPropagation()
    setSelectedFileId(file.id)
    void navigator.clipboard.writeText(file.code)
    setCopiedId(file.id)
    toast.success(`Đã sao chép mã nguồn: "${file.name}"!`)
    setTimeout(() => setCopiedId(null), 2000)
  }

  // Filter groups and files based on search
  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return DEFAULT_CODE_GROUPS

    return DEFAULT_CODE_GROUPS.map((group) => {
      const matchGroup = group.name.toLowerCase().includes(q)
      const matchedFiles = group.files.filter((f) => f.name.toLowerCase().includes(q))

      if (matchGroup) return group
      return {
        ...group,
        files: matchedFiles,
      }
    }).filter((g) => g.files.length > 0)
  }, [search])

  const totalFiles = useMemo(() => {
    return DEFAULT_CODE_GROUPS.reduce((acc, g) => acc + g.files.length, 0)
  }, [])

  return (
    <div className="flex h-full flex-col bg-white dark:bg-[#080e1a]">
      {/* Header Panel */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200/80 bg-slate-50/50 px-3.5 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <div className="flex items-center gap-2">
          <Code2 size={15} className="text-blue-600 dark:text-blue-400" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white">Scripts & Code</span>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {totalFiles}
          </span>
        </div>
        <span className="rounded-full bg-slate-200/80 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          Scripts
        </span>
      </div>

      {/* Search Bar */}
      <div className="shrink-0 border-b border-slate-200/80 p-2.5 dark:border-slate-800/80">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm kiếm file script..."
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
      </div>

      {/* Main Content Area - Just Script Names, No Preview Code */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 font-sans">
        {filteredGroups.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Không tìm thấy file script phù hợp với "{search}"
          </div>
        ) : (
          <div className="space-y-4">
            {filteredGroups.map((group) => {
              const isCollapsed = collapsedGroups[group.id] ?? false
              const GroupIcon = group.icon

              return (
                <div key={group.id} className="select-none">
                  {/* Category Level Header */}
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className="group flex w-full items-center gap-2 rounded-md py-1 px-1.5 text-left transition-colors hover:bg-slate-100/70 dark:hover:bg-slate-800/50"
                  >
                    <span className="text-slate-700 transition-transform dark:text-slate-300">
                      {isCollapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                    </span>
                    <GroupIcon size={18} className="text-[#0284c7] shrink-0" />
                    <span className="text-sm font-bold tracking-tight text-[#0f2b5c] dark:text-sky-300">
                      {group.name}
                    </span>
                    <span className="ml-auto rounded-full bg-blue-50 px-1.5 py-0.2 text-[10px] font-semibold text-blue-600 dark:bg-blue-950/60 dark:text-blue-300">
                      {group.files.length}
                    </span>
                  </button>

                  {/* Children Items - Show Script Name Only */}
                  {!isCollapsed && (
                    <div className="mt-1.5 space-y-1 pl-2">
                      {group.files.map((file) => {
                        const isSelected = selectedFileId === file.id
                        const isCopied = copiedId === file.id

                        return (
                          <div
                            key={file.id}
                            onClick={() => setSelectedFileId(file.id)}
                            className={cn(
                              'group flex cursor-pointer items-center justify-between rounded-lg border py-2 px-2.5 transition-all shadow-2xs',
                              isSelected
                                ? 'border-blue-500/50 bg-blue-50/60 ring-1 ring-blue-500/20 dark:border-blue-500/50 dark:bg-[#102347]/50'
                                : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/80 dark:border-slate-800 dark:bg-[#0c1629] dark:hover:border-slate-700 dark:hover:bg-slate-800/60',
                            )}
                          >
                            {/* File Name Only */}
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <FileCode size={15} className="text-slate-400 group-hover:text-blue-600 dark:text-slate-500 dark:group-hover:text-sky-400 shrink-0" />
                              <span className="truncate font-mono text-xs font-semibold text-[#0f2b5c] dark:text-sky-200">
                                {file.name}
                              </span>
                            </div>

                            {/* Copy button */}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={(e) => copyScript(file, e)}
                              className="h-6 w-6 p-0 text-slate-400 hover:text-slate-900 dark:text-slate-500 dark:hover:text-white shrink-0"
                              title="Sao chép mã"
                              aria-label="Sao chép mã"
                            >
                              {isCopied ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                            </Button>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
