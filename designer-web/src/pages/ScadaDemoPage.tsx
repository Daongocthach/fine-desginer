import { useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Cpu,
  Database,
  Layers,
  Play,
  RotateCcw,
  Sliders,
  Square,
} from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/common/components/ui/card'
import { Label } from '@/common/components/ui/label'
import { Switch } from '@/common/components/ui/switch'
import { ColorInput } from '@/common/components/ui/color-input'
import {
  MotorPump,
  WaterTank,
  RawWaterBasin,
  PressureGauge,
  FlowMeter,
  mapMotorPlcToMotorProps,
  mapTankPlcToTankProps,
  type MotorPumpStatus,
} from '@/features/widgets/components/scada'

export default function ScadaDemoPage() {
  // --- MOTOR 01 STATE ---
  const [motor01Status, setMotor01Status] = useState<MotorPumpStatus>('running')
  const [motor01Color, setMotor01Color] = useState('#16a34a')
  const [motor01Animation, setMotor01Animation] = useState(true)
  const [motor01RotationMs, setMotor01RotationMs] = useState(800)
  const [motor01Blink, setMotor01Blink] = useState(true)
  const [motor01BlinkMs, setMotor01BlinkMs] = useState(600)
  const [motor01Speed] = useState(1450)
  const [motor01Current] = useState(12.4)
  const [motor01Pressure] = useState(3.2)

  // --- MOTOR 02 STATE ---
  const [motor02Status, setMotor02Status] = useState<MotorPumpStatus>('stopped')
  const [motor02Color, setMotor02Color] = useState('#64748b')

  // --- MOTOR 03 (FAULT TEST INSTANCE) ---
  const [motor03Status, setMotor03Status] = useState<MotorPumpStatus>('fault')

  // --- TANK CLEAN WATER STATE ---
  const [tankLevel, setTankLevel] = useState(72)
  const [tankWaterColor, setTankWaterColor] = useState('#38bdf8')
  const [tankWave, setTankWave] = useState(true)
  const [tankAlarm, setTankAlarm] = useState(false)
  const [tankTransitionMs, setTankTransitionMs] = useState(600)

  // --- RAW WATER BASIN STATE ---
  const [basinLevel, setBasinLevel] = useState(65)

  // --- PRESSURE GAUGE STATE ---
  const [gaugePressure, setGaugePressure] = useState(3.2)

  // --- SIMULATION AUTO-FILL LOOP ---
  const [isSimulating, setIsSimulating] = useState(false)

  // Live Clock
  const [timeStr, setTimeStr] = useState(() => new Date().toLocaleTimeString())
  useEffect(() => {
    const timer = setInterval(() => setTimeStr(new Date().toLocaleTimeString()), 1000)
    return () => clearInterval(timer)
  }, [])

  // Auto fill simulation effect
  useEffect(() => {
    if (!isSimulating) return
    const interval = setInterval(() => {
      setTankLevel((prev) => {
        if (prev >= 98) return 15
        return Math.min(100, prev + 3)
      })
      setGaugePressure(() => {
        const next = 2.5 + Math.random() * 1.5
        return Math.round(next * 10) / 10
      })
    }, 1200)
    return () => clearInterval(interval)
  }, [isSimulating])

  // PLC Adapter Verification Example
  const testPlcMotor = mapMotorPlcToMotorProps({
    running: { value: motor01Status === 'running', quality: 'GOOD' },
    fault: { value: motor01Status === 'fault', quality: 'GOOD' },
    speed: { value: motor01Speed, quality: 'GOOD' },
    current: { value: motor01Current, quality: 'GOOD' },
    pressure: { value: motor01Pressure, quality: 'GOOD' },
  })

  const testPlcTank = mapTankPlcToTankProps({
    level: { value: tankLevel, quality: 'GOOD' },
    highAlarm: { value: tankAlarm || tankLevel > 90, quality: 'GOOD' },
  })

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col">
      {/* 1. SCADA INDUSTRIAL HEADER (Giống thanh tiêu đề trong ảnh mẫu) */}
      <header className="border-b border-slate-800 bg-slate-950 px-6 py-3 flex flex-wrap items-center justify-between gap-4 shadow-md">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 font-black text-white shadow-lg">
            SCADA
          </div>
          <div>
            <h1 className="text-base font-bold tracking-wide text-white uppercase">
              HỆ THỐNG BƠM & BỒN NƯỚC
            </h1>
            <p className="text-xs text-slate-400">Nhà máy xử lý nước công nghiệp — FINE SCADA Demo</p>
          </div>
        </div>

        {/* Industrial Communication Status Badges */}
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
          <div className="flex items-center gap-1.5 rounded-full bg-slate-800/80 px-3 py-1 text-slate-300">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>PLC (Modbus TCP)</span>
            <span className="text-emerald-400 font-bold">Online</span>
          </div>

          <div className="flex items-center gap-1.5 rounded-full bg-slate-800/80 px-3 py-1 text-slate-300">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>OPC UA Server</span>
            <span className="text-emerald-400 font-bold">Online</span>
          </div>

          <div className="flex items-center gap-1.5 rounded-full bg-slate-800/80 px-3 py-1 text-slate-300">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>Database (SQL)</span>
            <span className="text-emerald-400 font-bold">Online</span>
          </div>

          {/* Alarm Badge */}
          <div className="flex items-center gap-1.5 rounded-md bg-rose-500/20 px-2.5 py-1 text-rose-300 border border-rose-500/40">
            <AlertTriangle size={13} className="text-rose-400" />
            <span className="font-bold">{motor03Status === 'fault' ? '1 Cảnh báo' : '0 Cảnh báo'}</span>
          </div>

          {/* Clock */}
          <div className="font-mono text-sm font-semibold text-slate-300 border-l border-slate-800 pl-4">
            {timeStr}
          </div>
        </div>
      </header>

      {/* 2. MAIN PROCESS DIAGRAM CANVAS (Sơ đồ công nghệ chân thực) */}
      <main className="flex-1 p-6 space-y-6 max-w-7xl mx-auto w-full">
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-6 shadow-xl backdrop-blur-sm relative overflow-hidden">
          <div className="flex items-center justify-between pb-4 border-b border-slate-800/80 mb-6">
            <div className="flex items-center gap-2">
              <Activity size={18} className="text-blue-400" />
              <h2 className="font-bold text-sm uppercase tracking-wider text-slate-200">
                SƠ ĐỒ CÔNG NGHỆ (P&ID REALISTIC VECTOR)
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant={isSimulating ? 'destructive' : 'default'}
                size="sm"
                className="h-8 gap-1.5 text-xs font-semibold"
                onClick={() => setIsSimulating(!isSimulating)}
              >
                {isSimulating ? <Square size={13} /> : <Play size={13} />}
                {isSimulating ? 'Dừng mô phỏng' : 'Mô phỏng tự động nạp'}
              </Button>
            </div>
          </div>

          {/* PROCESS PIPING & EQUIPMENT LAYOUT */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* CỘT 1: BỂ NƯỚC THÔ (3 cols) */}
            <div className="lg:col-span-3 flex flex-col items-center justify-center p-3 rounded-lg bg-slate-900/60 border border-slate-800/60">
              <RawWaterBasin
                level={basinLevel}
                transmitterValue={`${((basinLevel / 100) * 3.2).toFixed(1)} m`}
                waveEnabled={tankWave}
                className="w-full max-w-[240px]"
              />
            </div>

            {/* CỘT 2: CỤM BƠM (BƠM 01 RUNNING, BƠM 02 STOPPED, BƠM 03 FAULT) (5 cols) */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              {/* Bơm 01 (Đang chạy hoặc điều khiển tùy chỉnh) */}
              <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800/60">
                <MotorPump
                  status={motor01Status}
                  bodyColor={motor01Color}
                  animationEnabled={motor01Animation}
                  rotationDurationMs={motor01RotationMs}
                  blinkEnabled={motor01Blink}
                  blinkPeriodMs={motor01BlinkMs}
                  label="BƠM 01"
                  speedRpm={motor01Status === 'running' ? motor01Speed : 0}
                  currentA={motor01Status === 'running' ? motor01Current : 0}
                  pressureBar={motor01Status === 'running' ? motor01Pressure : 0}
                  className="w-full"
                />
              </div>

              {/* Bơm 02 (Đang dừng - Thân xám) */}
              <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800/60">
                <MotorPump
                  status={motor02Status}
                  bodyColor={motor02Color}
                  animationEnabled={motor01Animation}
                  rotationDurationMs={motor01RotationMs}
                  label="BƠM 02"
                  speedRpm={0}
                  currentA={0}
                  pressureBar={0}
                  className="w-full"
                />
              </div>
            </div>

            {/* CỘT 3: BỒN NƯỚC SẠCH (3 cols) */}
            <div className="lg:col-span-3 flex flex-col items-center justify-center p-3 rounded-lg bg-slate-900/60 border border-slate-800/60">
              <WaterTank
                level={tankLevel}
                waterColor={tankWaterColor}
                waveEnabled={tankWave}
                alarmActive={tankAlarm || tankLevel >= 95}
                transitionDurationMs={tankTransitionMs}
                className="w-full max-w-[230px]"
              />
            </div>

            {/* CỘT 4: ĐỒNG HỒ ÁP SUẤT & LƯU LƯỢNG RA SẢN XUẤT (1 col) */}
            <div className="lg:col-span-1 flex flex-col items-center justify-around gap-4 p-2 rounded-lg bg-slate-900/60 border border-slate-800/60">
              <PressureGauge
                value={gaugePressure}
                tagCode="PT-201"
                className="w-full max-w-[110px]"
              />
              <FlowMeter
                value={motor01Status === 'running' ? 38.7 : 0}
                tagCode="FT-201"
                className="w-full max-w-[100px]"
              />
            </div>
          </div>
        </div>

        {/* 3. INTERACTIVE CONTROL DASHBOARD (Bảng điều khiển tương tác bằng shadcn/ui) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* CARD 1: ĐIỀU KHIỂN MOTOR BƠM 01 */}
          <Card className="bg-slate-950/80 border-slate-800 text-slate-200 shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Sliders size={16} className="text-emerald-400" />
                Điều khiển Motor Bơm 01
              </CardTitle>
              <CardDescription className="text-xs text-slate-400">
                Thử nghiệm đổi trạng thái, màu sắc và chu kỳ quay minh họa
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              {/* Chọn trạng thái status */}
              <div className="space-y-1.5">
                <Label className="text-slate-300 font-semibold">Trạng thái (status):</Label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['running', 'stopped', 'fault', 'unknown'] as MotorPumpStatus[]).map((st) => (
                    <Button
                      key={st}
                      type="button"
                      size="sm"
                      variant={motor01Status === st ? 'default' : 'outline'}
                      className={`h-7 text-[11px] uppercase font-bold ${
                        motor01Status === st
                          ? st === 'running'
                            ? 'bg-emerald-600 hover:bg-emerald-700'
                            : st === 'stopped'
                              ? 'bg-slate-700 hover:bg-slate-800'
                              : st === 'fault'
                                ? 'bg-rose-600 hover:bg-rose-700'
                                : 'bg-amber-600 hover:bg-amber-700'
                          : 'border-slate-700 bg-slate-900 text-slate-400 hover:bg-slate-800'
                      }`}
                      onClick={() => {
                        setMotor01Status(st)
                        if (st === 'running' && motor01Color === '#64748b') setMotor01Color('#16a34a')
                        if (st === 'stopped' && motor01Color === '#16a34a') setMotor01Color('#64748b')
                      }}
                    >
                      {st}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Bộ chọn màu thân motor (bodyColor) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-slate-300 font-semibold">Màu thân (bodyColor):</Label>
                  <span className="font-mono text-[11px] text-slate-400">{motor01Color}</span>
                </div>
                <div className="flex items-center gap-2">
                  <ColorInput
                    value={motor01Color}
                    onValueChange={setMotor01Color}
                    className="w-full bg-slate-900 border-slate-700 text-slate-200"
                  />
                  {/* Color Presets */}
                  <div className="flex gap-1 shrink-0">
                    <button
                      type="button"
                      title="Xanh công nghiệp"
                      className="h-7 w-7 rounded border border-slate-600 bg-[#16a34a]"
                      onClick={() => setMotor01Color('#16a34a')}
                    />
                    <button
                      type="button"
                      title="Xám tiêu chuẩn"
                      className="h-7 w-7 rounded border border-slate-600 bg-[#64748b]"
                      onClick={() => setMotor01Color('#64748b')}
                    />
                    <button
                      type="button"
                      title="Xanh dương"
                      className="h-7 w-7 rounded border border-slate-600 bg-[#2563eb]"
                      onClick={() => setMotor01Color('#2563eb')}
                    />
                    <button
                      type="button"
                      title="Cam công nghiệp"
                      className="h-7 w-7 rounded border border-slate-600 bg-[#ea580c]"
                      onClick={() => setMotor01Color('#ea580c')}
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-400">
                  Dù chọn màu nào, hiệu ứng kim loại bóng, gân tản nhiệt và bóng đổ 3D vẫn giữ nguyên.
                </p>
              </div>

              {/* Slider tốc độ quay rotationDurationMs */}
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <Label className="text-slate-300 font-semibold">Chu kỳ quay trục (rotationDurationMs):</Label>
                  <span className="font-mono font-bold text-emerald-400">{motor01RotationMs} ms</span>
                </div>
                <input
                  type="range"
                  min="200"
                  max="2000"
                  step="50"
                  value={motor01RotationMs}
                  onChange={(e) => setMotor01RotationMs(Number(e.target.value))}
                  className="w-full accent-emerald-500 bg-slate-800"
                />
              </div>

              {/* Công tắc animationEnabled */}
              <div className="flex items-center justify-between pt-1 border-t border-slate-800/80">
                <Label htmlFor="motor-anim-toggle" className="text-slate-300 cursor-pointer">
                  Bật hiệu ứng quay (animationEnabled)
                </Label>
                <Switch
                  id="motor-anim-toggle"
                  checked={motor01Animation}
                  onCheckedChange={setMotor01Animation}
                />
              </div>

              {/* Công tắc blink cảnh báo & Chu kỳ blink */}
              <div className="flex items-center justify-between">
                <Label htmlFor="motor-blink-toggle" className="text-slate-300 cursor-pointer">
                  Nhấp nháy khi lỗi (blinkEnabled)
                </Label>
                <Switch
                  id="motor-blink-toggle"
                  checked={motor01Blink}
                  onCheckedChange={setMotor01Blink}
                />
              </div>

              {motor01Blink && (
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Chu kỳ nhấp nháy (blinkPeriodMs):</span>
                    <span className="font-mono text-rose-400">{motor01BlinkMs} ms</span>
                  </div>
                  <input
                    type="range"
                    min="200"
                    max="1500"
                    step="50"
                    value={motor01BlinkMs}
                    onChange={(e) => setMotor01BlinkMs(Number(e.target.value))}
                    className="w-full accent-rose-500 bg-slate-800"
                  />
                </div>
              )}
            </CardContent>
          </Card>

          {/* CARD 2: ĐIỀU KHIỂN BỒN NƯỚC SẠCH */}
          <Card className="bg-slate-950/80 border-slate-800 text-slate-200 shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Layers size={16} className="text-blue-400" />
                Điều khiển Bồn Nước Sạch
              </CardTitle>
              <CardDescription className="text-xs text-slate-400">
                Thay đổi mức nước mượt mà theo clipPath và sóng nước
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              {/* Slider mức nước level */}
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <Label className="text-slate-300 font-semibold">Mức nước bồn (level):</Label>
                  <span className="font-mono font-bold text-sky-400 text-sm">{tankLevel} %</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={tankLevel}
                  onChange={(e) => setTankLevel(Number(e.target.value))}
                  className="w-full accent-sky-500 bg-slate-800"
                />
                <div className="flex justify-between gap-1 pt-1">
                  {[0, 25, 50, 75, 100].map((val) => (
                    <Button
                      key={val}
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[10px] border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                      onClick={() => setTankLevel(val)}
                    >
                      {val}%
                    </Button>
                  ))}
                </div>
              </div>

              {/* Màu nước (waterColor) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-slate-300 font-semibold">Màu nước (waterColor):</Label>
                  <span className="font-mono text-[11px] text-slate-400">{tankWaterColor}</span>
                </div>
                <ColorInput
                  value={tankWaterColor}
                  onValueChange={setTankWaterColor}
                  className="w-full bg-slate-900 border-slate-700 text-slate-200"
                />
              </div>

              {/* Thời gian chuyển tiếp (transitionDurationMs) */}
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <Label className="text-slate-300 font-semibold">Thời gian dâng/hạ (transitionMs):</Label>
                  <span className="font-mono font-bold text-sky-400">{tankTransitionMs} ms</span>
                </div>
                <input
                  type="range"
                  min="100"
                  max="2000"
                  step="100"
                  value={tankTransitionMs}
                  onChange={(e) => setTankTransitionMs(Number(e.target.value))}
                  className="w-full accent-sky-500 bg-slate-800"
                />
              </div>

              {/* Sóng nước waveEnabled */}
              <div className="flex items-center justify-between pt-1 border-t border-slate-800/80">
                <Label htmlFor="wave-toggle" className="text-slate-300 cursor-pointer">
                  Hiệu ứng sóng nước nhẹ (waveEnabled)
                </Label>
                <Switch
                  id="wave-toggle"
                  checked={tankWave}
                  onCheckedChange={setTankWave}
                />
              </div>

              {/* Cảnh báo mức cao alarmActive */}
              <div className="flex items-center justify-between">
                <Label htmlFor="alarm-toggle" className="text-slate-300 cursor-pointer flex items-center gap-1.5">
                  <AlertTriangle size={13} className="text-rose-400" />
                  Kích hoạt cảnh báo (alarmActive)
                </Label>
                <Switch
                  id="alarm-toggle"
                  checked={tankAlarm}
                  onCheckedChange={setTankAlarm}
                />
              </div>

              {/* Mức nước bể nước thô (basinLevel) */}
              <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                <div className="flex justify-between">
                  <span className="text-slate-400 font-semibold">Mức Bể Nước Thô (LT-101):</span>
                  <span className="font-mono text-cyan-400">{basinLevel}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={basinLevel}
                  onChange={(e) => setBasinLevel(Number(e.target.value))}
                  className="w-full accent-cyan-500 bg-slate-800"
                />
              </div>
            </CardContent>
          </Card>

          {/* CARD 3: KIỂM TRA ĐỘC LẬP & DATA ADAPTER PLC */}
          <Card className="bg-slate-950/80 border-slate-800 text-slate-200 shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Cpu size={16} className="text-purple-400" />
                Kiểm tra Tính Độc Lập & PLC Adapter
              </CardTitle>
              <CardDescription className="text-xs text-slate-400">
                Xác thực gradients/clipPath không xung đột giữa nhiều instance
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3.5 text-xs">
              {/* Instance Bơm 02 */}
              <div className="rounded-md border border-slate-800 bg-slate-900/80 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-300">Bơm 02:</span>
                  <div className="flex gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={motor02Status === 'stopped' ? 'default' : 'outline'}
                      className="h-5 px-2 text-[10px]"
                      onClick={() => {
                        setMotor02Status('stopped')
                        setMotor02Color('#64748b')
                      }}
                    >
                      Dừng
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={motor02Status === 'running' ? 'default' : 'outline'}
                      className="h-5 px-2 text-[10px]"
                      onClick={() => {
                        setMotor02Status('running')
                        setMotor02Color('#2563eb')
                      }}
                    >
                      Chạy
                    </Button>
                  </div>
                </div>
              </div>

              {/* Instance 3 độc lập (Fault Motor) */}
              <div className="rounded-md border border-slate-800 bg-slate-900/80 p-2.5">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
                  <span className="font-semibold text-slate-300">Instance Bơm 03 (Fault Sample):</span>
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant={motor03Status === 'fault' ? 'destructive' : 'outline'}
                      className="h-5 px-2 text-[10px]"
                      onClick={() => setMotor03Status('fault')}
                    >
                      Fault
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={motor03Status === 'running' ? 'default' : 'outline'}
                      className="h-5 px-2 text-[10px]"
                      onClick={() => setMotor03Status('running')}
                    >
                      Run
                    </Button>
                  </div>
                </div>
                <div className="pt-2">
                  <MotorPump
                    status={motor03Status}
                    label="BƠM 03 (DỰ PHÒNG)"
                    showBadges={false}
                    className="w-full max-h-[80px]"
                  />
                </div>
              </div>

              {/* PLC Tag Mapping Result Preview */}
              <div className="space-y-1.5 rounded-md bg-slate-900/90 border border-slate-800 p-2 font-mono text-[11px]">
                <div className="text-slate-400 font-bold flex items-center gap-1">
                  <Database size={11} className="text-blue-400" />
                  PLC Adapter Output:
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Motor01.Status:</span>
                  <span className="text-emerald-400 font-bold">{testPlcMotor.status}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Motor01.Connected:</span>
                  <span className="text-slate-200">{String(testPlcMotor.isConnected)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Tank01.ClampedLevel:</span>
                  <span className="text-sky-400 font-bold">{testPlcTank.level}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Tank01.AlarmActive:</span>
                  <span className={testPlcTank.alarmActive ? 'text-rose-400 font-bold' : 'text-slate-400'}>
                    {String(testPlcTank.alarmActive)}
                  </span>
                </div>
              </div>

              {/* Fast scenario actions */}
              <div className="flex flex-col gap-1.5 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                  onClick={() => {
                    setMotor01Status('running')
                    setMotor02Status('stopped')
                    setMotor03Status('fault')
                    setTankLevel(72)
                    setGaugePressure(3.2)
                    setTankAlarm(false)
                  }}
                >
                  <RotateCcw size={12} className="mr-1.5 text-slate-400" />
                  Khôi phục kịch bản mẫu
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}
