import { useState } from 'react'
import { Flame, Bell, ChevronDown } from 'lucide-react'

interface BoilerSystemHmiCanvasProps {
  screenName?: string
  backgroundColor?: string
  showGrid?: boolean
  gridSize?: number
  gridColor?: string
}

export default function BoilerSystemHmiCanvas(props: BoilerSystemHmiCanvasProps) {
  const screenName = props.screenName || '001 - Overview'
  const backgroundColor = props.backgroundColor || '#0B1220'
  const showGrid = props.showGrid ?? true
  const gridSize = props.gridSize || 10
  const gridColor = props.gridColor || '#1F2937'
  const [activeNav, setActiveNav] = useState('Overview')

  return (
    <div
      style={{
        backgroundColor,
        backgroundImage: showGrid
          ? `linear-gradient(to right, ${gridColor}22 1px, transparent 1px), linear-gradient(to bottom, ${gridColor}22 1px, transparent 1px)`
          : 'none',
        backgroundSize: `${gridSize * 2}px ${gridSize * 2}px`,
      }}
      className="relative w-full max-w-[1240px] aspect-[16/10] min-h-[680px] rounded-xl overflow-hidden border border-slate-800 shadow-2xl p-5 flex flex-col justify-between select-none text-white font-sans"
    >
      {/* 1. INTERNAL HEADER / TOP NAVIGATION BAR */}
      <div className="flex items-center justify-between z-10 border-b border-slate-800/80 pb-3">
        {/* Left Branding */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
            <Flame size={18} className="text-orange-400" />
          </div>
          <div>
            <div className="text-xs font-black tracking-widest text-white leading-none">FINE DESIGNER</div>
            <div className="text-[9px] font-semibold tracking-wider text-slate-400 mt-0.5">HMI / SCADA SOLUTION</div>
          </div>
        </div>

        {/* Center Nav Pills */}
        <div className="flex items-center bg-[#070d18] border border-slate-800 rounded-lg p-1 gap-1 text-xs">
          {['Overview', 'Process', 'Alarms', 'Trends', 'Settings'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveNav(tab)}
              className={`px-3 py-1 rounded-md transition font-medium text-[11px] ${
                activeNav === tab
                  ? 'bg-blue-600 text-white font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Right Status */}
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400 font-mono">Sep 17, 2026 10:24:36</span>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-semibold text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
            RUNNING
          </span>
        </div>
      </div>

      {/* 2. TITLE & TELEMETRY KPI METRICS BAR */}
      <div className="grid grid-cols-12 gap-4 items-center mt-2 z-10">
        {/* Title */}
        <div className="col-span-12 lg:col-span-4">
          <div className="flex items-baseline gap-2">
            <h1 className="text-2xl font-black text-white tracking-tight leading-none">Boiler System</h1>
            <span className="text-xs text-blue-400 font-mono font-medium">{screenName}</span>
          </div>
          <p className="text-xs text-slate-400 mt-1">Safe Operation · High Efficiency · Continuous Monitoring</p>
        </div>

        {/* 4 KPI Cards */}
        <div className="col-span-12 lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {/* Card 1: Steam Pressure */}
          <div className="bg-[#0b1424]/90 border border-slate-800/80 rounded-xl p-2.5 relative overflow-hidden">
            <div className="text-[10px] text-slate-400 font-medium">Steam Pressure</div>
            <div className="text-lg font-bold text-white mt-0.5 tracking-tight">
              12.5 <span className="text-xs text-slate-400 font-normal">bar</span>
            </div>
            <svg viewBox="0 0 60 15" className="w-full h-3 mt-1 stroke-cyan-400 fill-none stroke-[1.5]">
              <path d="M0 10 Q15 4, 30 9 T60 5" />
            </svg>
          </div>

          {/* Card 2: Steam Temperature */}
          <div className="bg-[#0b1424]/90 border border-slate-800/80 rounded-xl p-2.5 relative overflow-hidden">
            <div className="text-[10px] text-slate-400 font-medium">Steam Temperature</div>
            <div className="text-lg font-bold text-white mt-0.5 tracking-tight">
              185 <span className="text-xs text-slate-400 font-normal">°C</span>
            </div>
            <svg viewBox="0 0 60 15" className="w-full h-3 mt-1 stroke-cyan-400 fill-none stroke-[1.5]">
              <path d="M0 12 Q15 6, 30 10 T60 4" />
            </svg>
          </div>

          {/* Card 3: Feedwater Flow */}
          <div className="bg-[#0b1424]/90 border border-slate-800/80 rounded-xl p-2.5 relative overflow-hidden">
            <div className="text-[10px] text-slate-400 font-medium">Feedwater Flow</div>
            <div className="text-lg font-bold text-white mt-0.5 tracking-tight">
              42.6 <span className="text-xs text-slate-400 font-normal">m³/h</span>
            </div>
            <svg viewBox="0 0 60 15" className="w-full h-3 mt-1 stroke-cyan-400 fill-none stroke-[1.5]">
              <path d="M0 7 Q15 11, 30 5 T60 8" />
            </svg>
          </div>

          {/* Card 4: Boiler Level */}
          <div className="bg-[#0b1424]/90 border border-slate-800/80 rounded-xl p-2.5 relative overflow-hidden">
            <div className="text-[10px] text-slate-400 font-medium">Boiler Level</div>
            <div className="text-lg font-bold text-white mt-0.5 tracking-tight">
              68 <span className="text-xs text-slate-400 font-normal">%</span>
            </div>
            <svg viewBox="0 0 60 15" className="w-full h-3 mt-1 stroke-cyan-400 fill-none stroke-[1.5]">
              <path d="M0 10 Q15 13, 30 6 T60 9" />
            </svg>
          </div>
        </div>
      </div>

      {/* 3. CENTRAL P&ID INDUSTRIAL SCHEMATIC (SVG) */}
      <div className="relative flex-1 my-2 flex items-center justify-center min-h-[260px]">
        <svg
          viewBox="0 0 1000 360"
          className="w-full h-full filter drop-shadow-[0_8px_24px_rgba(0,0,0,0.7)]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            {/* Metallic Gradients */}
            <linearGradient id="tankMetal" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#223045" />
              <stop offset="40%" stopColor="#4f6585" />
              <stop offset="70%" stopColor="#35465e" />
              <stop offset="100%" stopColor="#1a2536" />
            </linearGradient>

            <linearGradient id="boilerMetal" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#3a4b64" />
              <stop offset="30%" stopColor="#5d759a" />
              <stop offset="70%" stopColor="#2f3e53" />
              <stop offset="100%" stopColor="#1e2938" />
            </linearGradient>

            <linearGradient id="waterLevel" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#0284c7" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.8" />
            </linearGradient>

            <linearGradient id="fireGrad" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#dc2626" />
              <stop offset="40%" stopColor="#f97316" />
              <stop offset="85%" stopColor="#fef08a" />
            </linearGradient>

            <linearGradient id="steamPipe" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="50%" stopColor="#f87171" />
              <stop offset="100%" stopColor="#b91c1c" />
            </linearGradient>

            <linearGradient id="waterPipe" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#0284c7" />
              <stop offset="50%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0369a1" />
            </linearGradient>

            <filter id="flameGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="5" result="glow" />
              <feComposite in="SourceGraphic" in2="glow" operator="over" />
            </filter>
          </defs>

          {/* PIPING NETWORK */}
          {/* Pipe from Feedwater Tank to Pump P-101 */}
          <path
            d="M 80 250 V 290 H 180"
            fill="none"
            stroke="url(#waterPipe)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Pipe from Pump P-101 to Boiler */}
          <path
            d="M 225 290 H 260 V 225 H 410"
            fill="none"
            stroke="url(#waterPipe)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Upper Steam Out Pipe from Boiler to Process */}
          <path
            d="M 640 160 H 770 V 135 H 880"
            fill="none"
            stroke="url(#steamPipe)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Branch down from Steam Pipe to Valve V-101 */}
          <path
            d="M 770 160 V 220 H 880"
            fill="none"
            stroke="url(#waterPipe)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Condensate Return pipe */}
          <path
            d="M 880 270 H 770 V 250 H 640"
            fill="none"
            stroke="url(#waterPipe)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* FEEDWATER TANK (LEFT) */}
          <g transform="translate(45, 100)">
            <text x="35" y="-12" fill="#cbd5e1" fontSize="11" fontWeight="bold" textAnchor="middle">
              Feedwater Tank
            </text>
            {/* Outer shell */}
            <rect x="0" y="0" width="70" height="150" rx="20" fill="url(#tankMetal)" stroke="#334155" strokeWidth="2" />
            {/* Fluid level inside */}
            <rect x="6" y="45" width="58" height="95" rx="8" fill="url(#waterLevel)" opacity="0.85" />
            {/* Tick marks */}
            <g fill="#e2e8f0" fontSize="8" fontWeight="bold" opacity="0.8">
              <line x1="50" y1="30" x2="60" y2="30" stroke="#fff" strokeWidth="1" />
              <text x="44" y="33" textAnchor="end">
                100
              </text>
              <line x1="50" y1="80" x2="60" y2="80" stroke="#fff" strokeWidth="1" />
              <text x="44" y="83" textAnchor="end">
                50
              </text>
              <line x1="50" y1="130" x2="60" y2="130" stroke="#fff" strokeWidth="1" />
              <text x="44" y="133" textAnchor="end">
                0
              </text>
            </g>
            {/* Support legs */}
            <rect x="10" y="150" width="8" height="25" fill="#1e293b" />
            <rect x="52" y="150" width="8" height="25" fill="#1e293b" />
          </g>

          {/* FEED PUMP P-101 */}
          <g transform="translate(170, 260)">
            <circle cx="28" cy="30" r="22" fill="#15803d" stroke="#166534" strokeWidth="3" />
            <circle cx="28" cy="30" r="10" fill="#22c55e" />
            <rect x="0" y="24" width="16" height="12" fill="#14532d" />
            <text x="28" y="65" fill="#94a3b8" fontSize="10" fontWeight="bold" textAnchor="middle">
              P-101
            </text>
            <text x="28" y="77" fill="#64748b" fontSize="9" textAnchor="middle">
              Feed Pump
            </text>
          </g>

          {/* SENSOR FT-101 */}
          <g transform="translate(325, 185)">
            <circle cx="15" cy="15" r="14" fill="#0f172a" stroke="#38bdf8" strokeWidth="2" />
            <text x="15" y="14" fill="#94a3b8" fontSize="7" fontWeight="bold" textAnchor="middle">
              FT-101
            </text>
            <text x="15" y="23" fill="#38bdf8" fontSize="8" fontWeight="bold" textAnchor="middle">
              42.6
            </text>
            <line x1="15" y1="29" x2="15" y2="40" stroke="#38bdf8" strokeWidth="2" />
          </g>

          {/* MAIN BOILER B-101 */}
          <g transform="translate(420, 110)">
            {/* Boiler Horizontal Vessel */}
            <rect
              x="0"
              y="30"
              width="220"
              height="140"
              rx="35"
              fill="url(#boilerMetal)"
              stroke="#475569"
              strokeWidth="2.5"
            />

            {/* Top Chimney & Valves */}
            <rect x="95" y="0" width="16" height="35" fill="#334155" stroke="#1e293b" />
            <circle cx="103" cy="2" r="10" fill="#475569" />

            {/* Vessel Seams / Rivets */}
            <line x1="45" y1="30" x2="45" y2="170" stroke="#1e293b" strokeWidth="2" opacity="0.6" />
            <line x1="175" y1="30" x2="175" y2="170" stroke="#1e293b" strokeWidth="2" opacity="0.6" />

            {/* Label */}
            <text x="110" y="58" fill="#e2e8f0" fontSize="12" fontWeight="900" textAnchor="middle">
              B-101
            </text>
            <text x="110" y="70" fill="#94a3b8" fontSize="9" fontWeight="bold" textAnchor="middle">
              Boiler
            </text>

            {/* Fire Combustion Window */}
            <rect x="35" y="82" width="150" height="60" rx="8" fill="#090d16" stroke="#64748b" strokeWidth="2" />
            <rect x="39" y="86" width="142" height="52" rx="6" fill="url(#fireGrad)" filter="url(#flameGlow)" />
            {/* Animated flame inner highlights */}
            <path d="M 50 135 Q 70 95, 90 120 T 130 98 T 165 135 Z" fill="#fff7ed" opacity="0.85" />

            {/* Legs */}
            <rect x="30" y="170" width="16" height="30" fill="#1e293b" />
            <rect x="174" y="170" width="16" height="30" fill="#1e293b" />
          </g>

          {/* SENSORS ON BOILER: PT-101 & TT-101 */}
          <g transform="translate(450, 60)">
            <circle cx="14" cy="14" r="14" fill="#0f172a" stroke="#38bdf8" strokeWidth="2" />
            <text x="14" y="13" fill="#94a3b8" fontSize="7" fontWeight="bold" textAnchor="middle">
              PT-101
            </text>
            <text x="14" y="22" fill="#38bdf8" fontSize="8" fontWeight="bold" textAnchor="middle">
              12.5 bar
            </text>
            <line x1="14" y1="28" x2="14" y2="50" stroke="#38bdf8" strokeWidth="2" />
          </g>

          <g transform="translate(560, 60)">
            <circle cx="14" cy="14" r="14" fill="#0f172a" stroke="#f87171" strokeWidth="2" />
            <text x="14" y="13" fill="#94a3b8" fontSize="7" fontWeight="bold" textAnchor="middle">
              TT-101
            </text>
            <text x="14" y="22" fill="#f87171" fontSize="8" fontWeight="bold" textAnchor="middle">
              185 °C
            </text>
            <line x1="14" y1="28" x2="14" y2="50" stroke="#f87171" strokeWidth="2" />
          </g>

          {/* VALVES & LABELS (RIGHT SIDE) */}
          {/* Steam Out Arrow */}
          <text x="855" y="125" fill="#f87171" fontSize="10" fontWeight="bold">
            Steam Out
          </text>
          <polygon points="880,130 895,135 880,140" fill="#ef4444" />

          {/* V-101 Valve */}
          <g transform="translate(745, 175)">
            <rect x="0" y="0" width="48" height="24" rx="4" fill="#0b1424" stroke="#22c55e" strokeWidth="1.5" />
            <text x="24" y="10" fill="#94a3b8" fontSize="7" fontWeight="bold" textAnchor="middle">
              V-101
            </text>
            <text x="24" y="19" fill="#22c55e" fontSize="8" fontWeight="bold" textAnchor="middle">
              OPEN
            </text>
          </g>
          <text x="850" y="215" fill="#94a3b8" fontSize="10">
            To Process &rarr;
          </text>

          {/* V-102 Valve */}
          <g transform="translate(745, 270)">
            <rect x="0" y="0" width="48" height="24" rx="4" fill="#0b1424" stroke="#ef4444" strokeWidth="1.5" />
            <text x="24" y="10" fill="#94a3b8" fontSize="7" fontWeight="bold" textAnchor="middle">
              V-102
            </text>
            <text x="24" y="19" fill="#ef4444" fontSize="8" fontWeight="bold" textAnchor="middle">
              CLOSED
            </text>
          </g>
          <text x="830" y="300" fill="#38bdf8" fontSize="10">
            Condensate Return &larr;
          </text>
        </svg>
      </div>

      {/* 4. BOTTOM DUAL CARDS: ALARM SUMMARY & RECENT TREND CHART */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 z-10">
        {/* Left: Alarm Summary Table */}
        <div className="md:col-span-6 bg-[#080f1e]/90 border border-slate-800 rounded-xl p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-2 mb-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <Bell size={13} className="text-rose-400" />
              <span>Alarm Summary</span>
            </div>
            <span className="text-[10px] text-slate-500">Auto-refresh: 1s</span>
          </div>

          <table className="w-full text-left text-[10px]">
            <thead>
              <tr className="text-slate-500 border-b border-slate-800/60 font-semibold">
                <th className="pb-1">Time</th>
                <th className="pb-1">Tag</th>
                <th className="pb-1">Message</th>
                <th className="pb-1 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40 text-slate-300">
              <tr>
                <td className="py-1 text-slate-400 font-mono">10:20:15</td>
                <td className="py-1 font-mono text-cyan-400">PT-101</td>
                <td className="py-1 truncate max-w-[140px]">High pressure alarm</td>
                <td className="py-1 text-right">
                  <span className="px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-400 font-bold border border-rose-500/30">
                    ACTIVE
                  </span>
                </td>
              </tr>
              <tr>
                <td className="py-1 text-slate-400 font-mono">09:18:32</td>
                <td className="py-1 font-mono text-cyan-400">LT-101</td>
                <td className="py-1 truncate max-w-[140px]">Low level alarm</td>
                <td className="py-1 text-right">
                  <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-400 font-bold border border-amber-500/30">
                    ACK
                  </span>
                </td>
              </tr>
              <tr>
                <td className="py-1 text-slate-400 font-mono">08:45:11</td>
                <td className="py-1 font-mono text-cyan-400">TT-101</td>
                <td className="py-1 truncate max-w-[140px]">High temperature</td>
                <td className="py-1 text-right">
                  <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-400 font-bold border border-amber-500/30">
                    ACK
                  </span>
                </td>
              </tr>
              <tr>
                <td className="py-1 text-slate-400 font-mono">08:12:03</td>
                <td className="py-1 font-mono text-cyan-400">P-101</td>
                <td className="py-1 truncate max-w-[140px]">Pump overload</td>
                <td className="py-1 text-right">
                  <span className="px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-400 font-bold border border-blue-500/30">
                    NORMAL
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Right: Recent Trend Chart */}
        <div className="md:col-span-6 bg-[#080f1e]/90 border border-slate-800 rounded-xl p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-2 mb-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-cyan-400 stroke-current fill-none stroke-2">
                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
              </svg>
              <span>Recent Trend</span>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 text-[10px]">
                <span className="flex items-center gap-1 text-blue-400">
                  <span className="w-2 h-2 rounded-full bg-blue-400" /> Pressure (bar)
                </span>
                <span className="flex items-center gap-1 text-rose-400">
                  <span className="w-2 h-2 rounded-full bg-rose-400" /> Temperature (°C)
                </span>
              </div>
              <div className="flex items-center gap-1 text-[10px] bg-[#0c1628] border border-slate-800 px-1.5 py-0.5 rounded text-slate-400">
                <span>Last 1 hour</span>
                <ChevronDown size={10} />
              </div>
            </div>
          </div>

          {/* SVG Line Graph */}
          <div className="w-full h-24 relative mt-1">
            <svg viewBox="0 0 400 90" className="w-full h-full">
              {/* Horizontal Grid lines */}
              <line x1="25" y1="15" x2="395" y2="15" stroke="#1e293b" strokeDasharray="2 2" />
              <line x1="25" y1="40" x2="395" y2="40" stroke="#1e293b" strokeDasharray="2 2" />
              <line x1="25" y1="65" x2="395" y2="65" stroke="#1e293b" strokeDasharray="2 2" />
              <line x1="25" y1="80" x2="395" y2="80" stroke="#334155" />

              {/* Y Axis Labels */}
              <text x="20" y="18" fill="#64748b" fontSize="7" textAnchor="end">
                200
              </text>
              <text x="20" y="43" fill="#64748b" fontSize="7" textAnchor="end">
                150
              </text>
              <text x="20" y="68" fill="#64748b" fontSize="7" textAnchor="end">
                100
              </text>
              <text x="20" y="82" fill="#64748b" fontSize="7" textAnchor="end">
                0
              </text>

              {/* Trend Line 1: Temperature (Red) */}
              <path
                d="M 30 50 Q 80 42, 130 48 T 230 43 T 330 45 T 395 40"
                fill="none"
                stroke="#f43f5e"
                strokeWidth="2"
              />

              {/* Trend Line 2: Pressure (Blue) */}
              <path
                d="M 30 70 Q 80 65, 130 72 T 230 67 T 330 70 T 395 65"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2"
              />

              {/* X Axis Timestamps */}
              <text x="50" y="88" fill="#64748b" fontSize="7" textAnchor="middle">
                09:20
              </text>
              <text x="150" y="88" fill="#64748b" fontSize="7" textAnchor="middle">
                09:40
              </text>
              <text x="260" y="88" fill="#64748b" fontSize="7" textAnchor="middle">
                10:00
              </text>
              <text x="360" y="88" fill="#64748b" fontSize="7" textAnchor="middle">
                10:20
              </text>
            </svg>
          </div>
        </div>
      </div>
    </div>
  )
}
