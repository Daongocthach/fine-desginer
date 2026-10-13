import type { CSSProperties } from 'react'

export type MotorPumpStatus = 'running' | 'stopped' | 'fault' | 'unknown'

export interface MotorPumpProps {
  /** Stretch the drawing to the wrapper box (keeps its aspect ratio) instead of a fixed-height image. */
  fit?: boolean
  /** SCADA operating status of the motor/pump. */
  status: MotorPumpStatus
  /** Base body tint color (e.g. green '#16a34a', grey '#64748b', red '#ef4444'). Preserves 3D highlights & shadows. */
  bodyColor?: string
  /** Enables/disables rotation and visual animations. */
  animationEnabled?: boolean
  /** Duration of one full shaft rotation cycle in milliseconds (visual indication only). */
  rotationDurationMs?: number
  /** Enables/disables warning blink on fault state. */
  blinkEnabled?: boolean
  /** Blinking period in milliseconds when fault is active. */
  blinkPeriodMs?: number
  /** Equipment label (e.g., 'BƠM 01'). */
  label?: string
  /** Optional telemetry speed readout in rpm. */
  speedRpm?: number | string
  /** Optional telemetry current readout in A. */
  currentA?: number | string
  /** Optional telemetry discharge pressure in bar. */
  pressureBar?: number | string
  /** Whether to render telemetry badges alongside the SVG. Default true. */
  showBadges?: boolean
  /** Custom wrapper CSS class. */
  className?: string
  /** Custom inline style. */
  style?: CSSProperties
  /** Optional custom ID prefix for SVG gradients/clips (defaults to unique useId). */
  id?: string
}

export interface WaterTankProps {
  /** Stretch the drawing to the wrapper box (keeps its aspect ratio) instead of a fixed-height image. */
  fit?: boolean
  /** Text of the value readout instead of the formatted value (e.g. "—" without data). */
  valueText?: string
  /** Water fill level from 0 to 100 percent. Clamped automatically. */
  level: number
  /** Color of the liquid water (default '#38bdf8'). */
  waterColor?: string
  /** Enables gentle liquid surface wave animation. */
  waveEnabled?: boolean
  /** Liquid level height transition time in milliseconds. */
  transitionDurationMs?: number
  /** High/critical alarm active trigger. */
  alarmActive?: boolean
  /** Blinking period in milliseconds when alarm is active. */
  blinkPeriodMs?: number
  /** Tank label (e.g., 'BỒN NƯỚC SẠCH'). */
  label?: string
  /** Instrument tag code (e.g., 'LT-201'). */
  tagCode?: string
  /** Unit of measurement (default '%'). */
  unit?: string
  /** Whether to show graduated scale ticks on the left. Default true. */
  showScale?: boolean
  /** Custom wrapper CSS class. */
  className?: string
  /** Custom inline style. */
  style?: CSSProperties
  /** Optional custom ID prefix for SVG gradients/clips. */
  id?: string
}

export interface RawWaterBasinProps {
  /** Color of the basin label above the drawing. */
  labelColor?: string
  /** Stretch the drawing to the wrapper box (keeps its aspect ratio) instead of a fixed-height image. */
  fit?: boolean
  /** Water fill level from 0 to 100 percent. */
  level: number
  /** Color of the raw water (default '#0284c7'). */
  waterColor?: string
  /** Enables gentle water surface wave animation. */
  waveEnabled?: boolean
  /** Equipment label (e.g., 'BỂ NƯỚC THÔ'). */
  label?: string
  /** Instrument tag code (e.g., 'LT-101'). */
  tagCode?: string
  /** Transmitter reading display string (e.g., '2.1 m'). */
  transmitterValue?: string
  /** Custom wrapper CSS class. */
  className?: string
  /** Custom inline style. */
  style?: CSSProperties
  /** Optional custom ID prefix. */
  id?: string
}

export interface PressureGaugeProps {
  /** Stretch the drawing to the wrapper box (keeps its aspect ratio) instead of a fixed-height image. */
  fit?: boolean
  /** Text of the value readout instead of the formatted value (e.g. "—" without data). */
  valueText?: string
  /** Current gauge reading (e.g., 3.2). */
  value: number
  /** Scale minimum value. Default 0. */
  min?: number
  /** Scale maximum value. Default 10. */
  max?: number
  /** Engineering unit. Default 'bar'. */
  unit?: string
  /** Gauge tag code or label (e.g., 'PT-201'). */
  tagCode?: string
  /** Custom wrapper CSS class. */
  className?: string
  /** Custom inline style. */
  style?: CSSProperties
  /** Optional custom ID prefix. */
  id?: string
}

export interface FlowMeterProps {
  /** Stretch the drawing to the wrapper box (keeps its aspect ratio) instead of a fixed-height image. */
  fit?: boolean
  /** Text of the value readout instead of the formatted value (e.g. "—" without data). */
  valueText?: string
  /** Flow rate reading (e.g., 42.5). */
  value: number
  /** Engineering unit (default 'm³/h'). */
  unit?: string
  /** Flow meter tag code (e.g., 'FT-101'). */
  tagCode?: string
  /** Custom wrapper CSS class. */
  className?: string
  /** Custom inline style. */
  style?: CSSProperties
  /** Optional custom ID prefix. */
  id?: string
}

/** PLC Tag snapshot data structure for data binding adapters. */
export interface PlcTagSnapshot<T = unknown> {
  value: T
  quality?: 'GOOD' | 'BAD' | 'UNCERTAIN'
  timestamp?: number | string
  isStale?: boolean
}
