import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MotorPump } from './MotorPump'
import { WaterTank } from './WaterTank'
import { RawWaterBasin } from './RawWaterBasin'
import { PressureGauge } from './PressureGauge'
import { FlowMeter } from './FlowMeter'
import { mapMotorPlcToMotorProps, mapTankPlcToTankProps } from './scada-adapter'

describe('SCADA MotorPump Component', () => {
  it('renders running status with telemetry readouts and badge', () => {
    render(
      <MotorPump
        status="running"
        label="BƠM 01"
        speedRpm={1450}
        currentA={12.4}
        pressureBar={3.2}
      />,
    )

    expect(screen.getByRole('img', { name: /BƠM 01 - running/i })).toBeInTheDocument()
    expect(screen.getByText('RUNNING')).toBeInTheDocument()
    expect(screen.getByText(/1450/)).toBeInTheDocument()
    expect(screen.getByText(/12.4/)).toBeInTheDocument()
    expect(screen.getByText(/3.2/)).toBeInTheDocument()
  })

  it('renders stopped status with stopped badge', () => {
    render(<MotorPump status="stopped" label="BƠM 02" />)
    expect(screen.getByRole('img', { name: /BƠM 02 - stopped/i })).toBeInTheDocument()
    expect(screen.getByText('STOPPED')).toBeInTheDocument()
  })

  it('renders fault status with flashing beacon and badge', () => {
    const { container } = render(<MotorPump status="fault" label="BƠM 03" blinkEnabled={true} />)
    expect(screen.getByRole('img', { name: /BƠM 03 - fault/i })).toBeInTheDocument()
    expect(screen.getByText('FAULT')).toBeInTheDocument()
    expect(container.querySelector('#fault-indicator')).toBeInTheDocument()
  })

  it('generates unique instance IDs to prevent gradient and clip collisions', () => {
    const { container: c1 } = render(<MotorPump status="running" />)
    const { container: c2 } = render(<MotorPump status="stopped" />)

    const defs1 = c1.querySelector('defs')?.innerHTML ?? ''
    const defs2 = c2.querySelector('defs')?.innerHTML ?? ''

    // IDs should be defined and independent
    expect(defs1).toContain('skidGrad')
    expect(defs2).toContain('skidGrad')
    expect(defs1).not.toBe(defs2)
  })

  it('supports custom bodyColor while preserving 3D cylindrical shading', () => {
    const { container } = render(<MotorPump status="running" bodyColor="#2563eb" />)
    const stator = container.querySelector('#motor-stator rect[fill="#2563eb"]')
    expect(stator).toBeInTheDocument()
  })
})

describe('SCADA WaterTank Component', () => {
  it('renders level, tag code, and unit properly', () => {
    render(<WaterTank level={72} label="BỒN NƯỚC SẠCH" tagCode="LT-201" />)
    expect(screen.getByRole('img', { name: /BỒN NƯỚC SẠCH - 72%/i })).toBeInTheDocument()
    expect(screen.getByText('LT-201')).toBeInTheDocument()
    expect(screen.getByText('72')).toBeInTheDocument()
  })

  it('clamps level strictly between 0% and 100%', () => {
    const { rerender } = render(<WaterTank level={-25} label="BỒN TEST" />)
    expect(screen.getByRole('img', { name: /BỒN TEST - 0%/i })).toBeInTheDocument()

    rerender(<WaterTank level={140} label="BỒN TEST" />)
    expect(screen.getByRole('img', { name: /BỒN TEST - 100%/i })).toBeInTheDocument()
  })

  it('renders alarm beacon when alarmActive is true', () => {
    const { container } = render(<WaterTank level={95} alarmActive={true} />)
    expect(container.querySelector('#tank-alarm')).toBeInTheDocument()
  })
})

describe('SCADA RawWaterBasin, PressureGauge and FlowMeter', () => {
  it('renders raw water basin with transmitter value', () => {
    render(<RawWaterBasin level={65} transmitterValue="2.1 m" tagCode="LT-101" />)
    expect(screen.getByText('LT-101')).toBeInTheDocument()
    expect(screen.getByText('2.1 m')).toBeInTheDocument()
  })

  it('renders pressure gauge with needle rotation', () => {
    const { container } = render(<PressureGauge value={3.2} max={10} tagCode="PT-201" />)
    expect(screen.getByRole('img', { name: /PT-201 - 3.2 bar/i })).toBeInTheDocument()
    const needle = container.querySelector('#gauge-needle')
    expect(needle).toBeInTheDocument()
  })

  it('renders flow meter with flow value', () => {
    render(<FlowMeter value={42.5} tagCode="FT-101" />)
    expect(screen.getByText('FT-101')).toBeInTheDocument()
    expect(screen.getAllByText('42.5').length).toBeGreaterThan(0)
  })
})

describe('SCADA PLC Adapter Logic', () => {
  it('maps PLC motor tags with fault overriding running state', () => {
    const result = mapMotorPlcToMotorProps({
      running: { value: true, quality: 'GOOD' },
      fault: { value: true, quality: 'GOOD' },
    })

    expect(result.status).toBe('fault')
    expect(result.bodyColor).toBe('#ef4444')
    expect(result.isConnected).toBe(true)
  })

  it('maps PLC motor tags to unknown when disconnected', () => {
    const result = mapMotorPlcToMotorProps({
      running: { value: true, quality: 'BAD' },
      fault: { value: false, quality: 'BAD' },
    })

    expect(result.status).toBe('unknown')
    expect(result.isConnected).toBe(false)
  })

  it('clamps PLC tank level strictly to 0-100%', () => {
    const overflow = mapTankPlcToTankProps({
      level: { value: 125, quality: 'GOOD' },
      highAlarm: { value: true, quality: 'GOOD' },
    })
    expect(overflow.level).toBe(100)
    expect(overflow.alarmActive).toBe(true)

    const underflow = mapTankPlcToTankProps({
      level: { value: -10, quality: 'GOOD' },
    })
    expect(underflow.level).toBe(0)
  })
})
