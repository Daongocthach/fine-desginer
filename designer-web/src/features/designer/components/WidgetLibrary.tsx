import { useState, useMemo } from 'react'
import {
  Type,
  Image as ImageIcon,
  Square,
  Circle,
  Slash,
  Smile,
  MousePointerClick,
  ToggleLeft,
  ToggleRight,
  Hash,
  ChevronDown,
  ChevronRight,
  FormInput,
  Radio,
  Gauge,
  Database,
  Binary,
  Tag,
  BarChart,
  Activity,
  Cpu,
  Zap,
  Flame,
  Wind,
  LineChart,
  PieChart,
  Layout,
  Layers as LayersIcon,
  Bell,
  AlertOctagon,
  Search,
  Eye,
  Lock,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/sonner'

interface WidgetItem {
  id: string
  name: string
  icon: React.ComponentType<{ size?: number; className?: string }>
  badge?: string
}

interface WidgetCategory {
  id: string
  name: string
  widgets: WidgetItem[]
}

const CATEGORIES: WidgetCategory[] = [
  {
    id: 'basic',
    name: 'Basic',
    widgets: [
      { id: 'text', name: 'Text', icon: Type },
      { id: 'image', name: 'Image', icon: ImageIcon },
      { id: 'rectangle', name: 'Rectangle', icon: Square },
      { id: 'circle', name: 'Circle', icon: Circle },
      { id: 'line', name: 'Line', icon: Slash },
      { id: 'icon', name: 'Icon', icon: Smile },
    ],
  },
  {
    id: 'buttons',
    name: 'Buttons',
    widgets: [
      { id: 'button', name: 'Button', icon: MousePointerClick },
      { id: 'toggle', name: 'Toggle', icon: ToggleLeft },
      { id: 'switch', name: 'Switch', icon: ToggleRight },
    ],
  },
  {
    id: 'inputs',
    name: 'Inputs',
    widgets: [
      { id: 'numeric', name: 'Numeric', icon: Hash },
      { id: 'dropdown', name: 'Dropdown', icon: ChevronDown },
      { id: 'text_input', name: 'Text Input', icon: FormInput },
    ],
  },
  {
    id: 'displays',
    name: 'Displays',
    widgets: [
      { id: 'led', name: 'LED', icon: Radio, badge: 'green' },
      { id: 'gauge', name: 'Gauge', icon: Gauge },
      { id: 'tank', name: 'Tank', icon: Database },
      { id: 'value', name: '123 Value', icon: Binary },
      { id: 'label', name: 'Label', icon: Tag },
      { id: 'progress', name: 'Progress', icon: BarChart },
    ],
  },
  {
    id: 'industrial',
    name: 'Industrial',
    widgets: [
      { id: 'motor', name: 'Motor', icon: Cpu },
      { id: 'pump', name: 'Pump', icon: Zap },
      { id: 'valve', name: 'Valve', icon: Activity },
      { id: 'pipe', name: 'Pipe', icon: Slash },
      { id: 'flow_meter', name: 'Flow Meter', icon: Flame },
      { id: 'fan', name: 'Fan', icon: Wind },
    ],
  },
  {
    id: 'charts',
    name: 'Charts',
    widgets: [
      { id: 'trend', name: 'Trend', icon: LineChart },
      { id: 'bar_chart', name: 'Bar Chart', icon: BarChart },
      { id: 'pie_chart', name: 'Pie Chart', icon: PieChart },
    ],
  },
  {
    id: 'layout',
    name: 'Layout',
    widgets: [
      { id: 'frame', name: 'Frame', icon: Square },
      { id: 'group', name: 'Group', icon: Layout },
      { id: 'tab', name: 'Tab', icon: LayersIcon },
    ],
  },
  {
    id: 'alarm',
    name: 'Alarm',
    widgets: [
      { id: 'alarm_list', name: 'Alarm List', icon: Bell },
      { id: 'alarm_banner', name: 'Alarm Banner', icon: AlertOctagon },
      { id: 'alarm_icon', name: 'Alarm Icon', icon: Bell },
    ],
  },
]

export default function WidgetLibrary() {
  const [activeTab, setActiveTab] = useState<'widgets' | 'layers'>('widgets')
  const [search, setSearch] = useState('')
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({})

  const toggleCategory = (catId: string) => {
    setCollapsedCategories((prev) => ({ ...prev, [catId]: !prev[catId] }))
  }

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return CATEGORIES

    return CATEGORIES.map((cat) => ({
      ...cat,
      widgets: cat.widgets.filter((w) => w.name.toLowerCase().includes(q)),
    })).filter((cat) => cat.widgets.length > 0)
  }, [search])

  const handleWidgetDragStart = (e: React.DragEvent, widget: WidgetItem) => {
    e.dataTransfer.setData('application/json', JSON.stringify(widget))
    e.dataTransfer.effectAllowed = 'copy'
  }

  const handleWidgetClick = (widget: WidgetItem) => {
    toast.info(`Đã chọn widget: ${widget.name}. Bạn có thể kéo vào màn hình thiết kế.`)
  }

  return (
    <aside className="w-64 bg-white border-r border-slate-200 flex flex-col h-full select-none shrink-0 z-20 text-xs text-slate-800 shadow-xs dark:bg-[#080e1a] dark:border-slate-800/80 dark:text-slate-200">
      {/* Top Tabs: Widgets vs Layers */}
      <div className="flex items-center border-b border-slate-200 bg-slate-50 shrink-0 dark:border-slate-800/80 dark:bg-[#09101d]">
        <button
          type="button"
          onClick={() => setActiveTab('widgets')}
          className={`flex-1 py-2.5 text-center font-semibold text-xs transition border-b-2 ${
            activeTab === 'widgets'
              ? 'border-blue-600 text-blue-600 bg-blue-50 dark:border-blue-500 dark:text-blue-300 dark:bg-blue-600/15'
              : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/40'
          }`}
        >
          Widgets
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('layers')}
          className={`flex-1 py-2.5 text-center font-semibold text-xs transition border-b-2 ${
            activeTab === 'layers'
              ? 'border-blue-600 text-blue-600 bg-blue-50 dark:border-blue-500 dark:text-blue-300 dark:bg-blue-600/15'
              : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/40'
          }`}
        >
          Layers
        </button>
      </div>

      {activeTab === 'widgets' ? (
        <>
          {/* Search Box */}
          <div className="p-3 border-b border-slate-200 bg-white shrink-0 dark:border-slate-800/60 dark:bg-[#080e1a]">
            <div className="relative">
              <Search
                size={14}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <Input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search widgets..."
                className="h-8 pl-7 pr-3 text-xs bg-white border-slate-200 hover:border-slate-300 text-slate-900 placeholder:text-slate-400 dark:bg-[#0c1629] dark:border-slate-700/90 dark:hover:border-slate-600 dark:text-slate-100 dark:placeholder:text-slate-400"
              />
            </div>
          </div>

          {/* Categories & Widget Tiles */}
          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {filteredCategories.map((category) => {
              const isCollapsed = collapsedCategories[category.id] ?? false

              return (
                <div key={category.id} className="space-y-2">
                  {/* Category Header */}
                  <button
                    type="button"
                    onClick={() => toggleCategory(category.id)}
                    className="w-full flex items-center justify-between text-slate-700 hover:text-slate-900 font-semibold text-xs tracking-wide uppercase transition dark:text-slate-200 dark:hover:text-white"
                  >
                    <span>{category.name}</span>
                    {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                  </button>

                  {/* Widget Grid Buttons */}
                  {!isCollapsed && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {category.widgets.map((widget) => {
                        const Icon = widget.icon
                        return (
                          <div
                            key={widget.id}
                            draggable
                            onDragStart={(e) => handleWidgetDragStart(e, widget)}
                            onClick={() => handleWidgetClick(widget)}
                            className="group flex flex-col items-center justify-center p-2 rounded-lg bg-slate-50/80 border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 hover:shadow-sm cursor-grab active:cursor-grabbing transition-all text-center dark:bg-[#0d172a] dark:border-slate-700/80 dark:hover:border-blue-400 dark:hover:bg-[#142342] dark:hover:shadow-md"
                          >
                            <div className="relative mb-1 text-blue-600 group-hover:text-blue-700 transition-colors dark:text-blue-400 dark:group-hover:text-blue-300">
                              <Icon size={19} />
                              {widget.badge === 'green' && (
                                <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_4px_#34d399]" />
                              )}
                            </div>
                            <span className="text-[11px] font-medium text-slate-800 group-hover:text-slate-900 dark:text-slate-100 dark:group-hover:text-white truncate w-full">
                              {widget.name}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      ) : (
        /* Layers Tab Content */
        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide px-2 py-1 dark:text-slate-400">
            Screen Layers
          </div>
          {[
            { id: 'l1', name: 'Header Navigation', type: 'Frame', locked: false, visible: true },
            { id: 'l2', name: 'KPI Telemetry Cards', type: 'Group', locked: false, visible: true },
            { id: 'l3', name: 'Boiler P&ID Schematic', type: 'Group', locked: true, visible: true },
            { id: 'l4', name: 'Feedwater Tank', type: 'Tank', locked: false, visible: true },
            { id: 'l5', name: 'Feed Pump P-101', type: 'Pump', locked: false, visible: true },
            { id: 'l6', name: 'B-101 Main Boiler', type: 'Industrial', locked: false, visible: true },
            { id: 'l7', name: 'Steam Out Piping', type: 'Pipe', locked: false, visible: true },
            { id: 'l8', name: 'Alarm Summary Table', type: 'Table', locked: false, visible: true },
            { id: 'l9', name: 'Recent Trend Chart', type: 'Chart', locked: false, visible: true },
          ].map((layer) => (
            <div
              key={layer.id}
              className="flex items-center justify-between p-2 rounded-lg bg-[#0b1324] border border-slate-800/60 hover:border-slate-700 text-xs text-slate-300"
            >
              <div className="flex items-center gap-2 min-w-0">
                <LayersIcon size={13} className="text-blue-400 shrink-0" />
                <span className="truncate">{layer.name}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0 text-slate-500">
                {layer.locked && <Lock size={12} className="text-amber-400/80" />}
                <Eye size={12} className="text-slate-400 hover:text-white cursor-pointer" />
              </div>
            </div>
          ))}
        </div>
      )}
    </aside>
  )
}
