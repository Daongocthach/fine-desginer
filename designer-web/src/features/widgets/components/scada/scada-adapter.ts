import type {
  MotorPumpProps,
  MotorPumpStatus,
  PlcTagSnapshot,
  WaterTankProps,
} from '../../types/scada-components.types'

export interface MotorPlcTags {
  running?: PlcTagSnapshot<boolean>
  fault?: PlcTagSnapshot<boolean>
  speed?: PlcTagSnapshot<number>
  current?: PlcTagSnapshot<number>
  pressure?: PlcTagSnapshot<number>
}

export interface TankPlcTags {
  level?: PlcTagSnapshot<number>
  highAlarm?: PlcTagSnapshot<boolean>
  lowAlarm?: PlcTagSnapshot<boolean>
}

export interface MotorAdapterResult {
  status: MotorPumpStatus
  bodyColor?: string
  isConnected: boolean
  isStale: boolean
  speedRpm?: number | string
  currentA?: number | string
  pressureBar?: number | string
  motorProps: Partial<MotorPumpProps>
}

export interface TankAdapterResult {
  level: number
  alarmActive: boolean
  isConnected: boolean
  isStale: boolean
  tankProps: Partial<WaterTankProps>
}

/**
 * Maps raw PLC motor tags to MotorPump component props.
 * - Fault state takes highest priority over Running.
 * - Disconnected (quality = BAD) or missing critical tags produce 'unknown' status.
 * - Stale data is flagged explicitly without pretending to be fresh normal status.
 */
export function mapMotorPlcToMotorProps(
  tags: MotorPlcTags,
  options?: { defaultColorRunning?: string; defaultColorStopped?: string },
): MotorAdapterResult {
  const runningTag = tags.running
  const faultTag = tags.fault

  // 1. Connection check: if both primary status tags are missing or flagged BAD, mark disconnected
  const isRunningBad = !runningTag || runningTag.quality === 'BAD'
  const isFaultBad = !faultTag || faultTag.quality === 'BAD'

  if (isRunningBad && isFaultBad) {
    return {
      status: 'unknown',
      isConnected: false,
      isStale: false,
      motorProps: {
        status: 'unknown',
        bodyColor: '#94a3b8',
        animationEnabled: false,
      },
    }
  }

  const isStale = Boolean(runningTag?.isStale || faultTag?.isStale)
  const isFault = Boolean(faultTag?.value) && faultTag?.quality !== 'BAD'
  const isRunning = Boolean(runningTag?.value) && runningTag?.quality !== 'BAD'

  let status: MotorPumpStatus = 'stopped'
  let bodyColor = options?.defaultColorStopped ?? '#64748b'

  if (isFault) {
    status = 'fault'
    bodyColor = '#ef4444'
  } else if (isRunning) {
    status = 'running'
    bodyColor = options?.defaultColorRunning ?? '#16a34a'
  }

  const speedRpm = tags.speed && tags.speed.quality !== 'BAD' ? tags.speed.value : undefined
  const currentA = tags.current && tags.current.quality !== 'BAD' ? tags.current.value : undefined
  const pressureBar = tags.pressure && tags.pressure.quality !== 'BAD' ? tags.pressure.value : undefined

  return {
    status,
    bodyColor,
    isConnected: true,
    isStale,
    speedRpm,
    currentA,
    pressureBar,
    motorProps: {
      status,
      bodyColor,
      animationEnabled: status === 'running',
      speedRpm,
      currentA,
      pressureBar,
    },
  }
}

/**
 * Maps raw PLC tank tags to WaterTank component props.
 * - Clamps level strictly between 0 and 100%.
 * - Disconnected quality preserves safe fallback without guessing normal tank state.
 */
export function mapTankPlcToTankProps(tags: TankPlcTags): TankAdapterResult {
  const levelTag = tags.level
  const highAlarmTag = tags.highAlarm
  const lowAlarmTag = tags.lowAlarm

  const isConnected = Boolean(levelTag && levelTag.quality !== 'BAD')
  const isStale = Boolean(levelTag?.isStale || highAlarmTag?.isStale || lowAlarmTag?.isStale)

  // Strictly clamp between 0 and 100%
  const rawLevel = typeof levelTag?.value === 'number' ? levelTag.value : 0
  const clampedLevel = Math.max(0, Math.min(100, Math.round(rawLevel * 10) / 10))

  const alarmActive = Boolean(
    (highAlarmTag?.value && highAlarmTag?.quality !== 'BAD') || (lowAlarmTag?.value && lowAlarmTag?.quality !== 'BAD'),
  )

  return {
    level: isConnected ? clampedLevel : 0,
    alarmActive,
    isConnected,
    isStale,
    tankProps: {
      level: isConnected ? clampedLevel : 0,
      alarmActive,
      waveEnabled: isConnected && clampedLevel > 0,
    },
  }
}
