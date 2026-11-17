import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { DesignerWidget } from '@/features/widgets/types'
import {
  CheckboxWidget,
  InputWidget,
  RadioWidget,
  RockerButtonWidget,
  SliderWidget,
  SwitchWidget,
  ToggleButtonWidget,
} from './ControlWidgets'
import { ButtonWidget } from './ButtonWidget'

describe('Runtime controls interaction and writing', () => {
  it('SWITCH: writes !active on click or Space', async () => {
    const onValueChange = vi.fn().mockResolvedValue(true)
    const widget = {
      id: 'w1',
      type: 'SWITCH',
      config: { label: 'Motor Switch' },
    } as unknown as DesignerWidget

    const { rerender } = render(<SwitchWidget widget={widget} value={false} onValueChange={onValueChange} />)

    const switchEl = screen.getByRole('switch', { name: 'Motor Switch' })
    expect(switchEl).toHaveAttribute('aria-checked', 'false')

    fireEvent.click(switchEl)
    expect(onValueChange).toHaveBeenCalledWith(true)

    rerender(<SwitchWidget widget={widget} value={true} onValueChange={onValueChange} />)
    expect(switchEl).toHaveAttribute('aria-checked', 'true')

    fireEvent.keyDown(switchEl, { key: ' ' })
    expect(onValueChange).toHaveBeenCalledWith(false)
  })

  it('CHECKBOX: writes !checked on click', async () => {
    const onValueChange = vi.fn().mockResolvedValue(true)
    const widget = {
      id: 'w2',
      type: 'CHECKBOX',
      config: { label: 'Enable Alarm' },
    } as unknown as DesignerWidget

    render(<CheckboxWidget widget={widget} value={1} onValueChange={onValueChange} />)
    const checkboxEl = screen.getByRole('checkbox', { name: 'Enable Alarm' })
    expect(checkboxEl).toHaveAttribute('aria-checked', 'true')

    fireEvent.click(checkboxEl)
    expect(onValueChange).toHaveBeenCalledWith(false)
  })

  it('CHECKBOX without label: left-aligned, renders box without text and writes value', async () => {
    const onValueChange = vi.fn().mockResolvedValue(true)
    const widget = {
      id: 'w2-nolabel',
      name: 'chk_pump',
      type: 'CHECKBOX',
      config: { label: '' },
    } as unknown as DesignerWidget

    const { container } = render(<CheckboxWidget widget={widget} value={false} onValueChange={onValueChange} />)
    const checkboxEl = screen.getByRole('checkbox')
    expect(checkboxEl).toHaveClass('justify-start')
    expect(checkboxEl).toHaveAttribute('aria-checked', 'false')
    expect(container.querySelector('span')).toBeNull()

    fireEvent.click(checkboxEl)
    expect(onValueChange).toHaveBeenCalledWith(true)
  })

  it('CHECKBOX without a write tag: toggles on the screen (runtime/preview) and scripts read the state', async () => {
    const { ScreenLocalValuesContext, ScreenLocalValuesStore } = await import(
      '@/features/project-code/script-host/screen-local-values'
    )
    const store = new ScreenLocalValuesStore()
    const widget = {
      id: 'w2-local',
      name: 'rememberCheckbox',
      type: 'CHECKBOX',
      config: { label: 'Keep me signed in', value: false },
    } as unknown as DesignerWidget
    render(
      <ScreenLocalValuesContext.Provider value={store}>
        <CheckboxWidget widget={widget} />
      </ScreenLocalValuesContext.Provider>,
    )
    const checkboxEl = screen.getByRole('checkbox', { name: 'Keep me signed in' })
    expect(checkboxEl).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(checkboxEl)
    expect(checkboxEl).toHaveAttribute('aria-checked', 'true')
    expect(store.getValue('rememberCheckbox')).toBe(true)
    fireEvent.click(checkboxEl)
    expect(checkboxEl).toHaveAttribute('aria-checked', 'false')
  })

  it('CHECKBOX without a write tag on the design canvas: not interactive', () => {
    const widget = { id: 'w2-canvas', type: 'CHECKBOX', config: { label: 'Keep' } } as unknown as DesignerWidget
    render(<CheckboxWidget widget={widget} />)
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('RADIO without label: left-aligned, renders dot without text and writes value', async () => {
    const onValueChange = vi.fn().mockResolvedValue(true)
    const widget = {
      id: 'w2-radio-nolabel',
      name: 'radio_item',
      type: 'RADIO',
      config: { label: '' },
    } as unknown as DesignerWidget

    const { container } = render(<RadioWidget widget={widget} value={false} onValueChange={onValueChange} />)
    const radioEl = screen.getByRole('radio')
    expect(radioEl).toHaveClass('justify-start')
    expect(radioEl).toHaveAttribute('aria-checked', 'false')
    expect(container.querySelector('span')).toBeNull()

    fireEvent.click(radioEl)
    expect(onValueChange).toHaveBeenCalledWith(true)
  })

  it('RADIO with label: left-aligned with text', () => {
    const widget = {
      id: 'w2-radio-label',
      type: 'RADIO',
      config: { label: 'Option A' },
    } as unknown as DesignerWidget

    const { container } = render(<RadioWidget widget={widget} value={true} />)
    expect(container.firstChild).toHaveClass('justify-start')
    expect(screen.getByText('Option A')).toBeInTheDocument()
  })

  it('TOGGLE_BUTTON: writes !active on click', async () => {
    const onValueChange = vi.fn().mockResolvedValue(true)
    const widget = {
      id: 'w3',
      type: 'TOGGLE_BUTTON',
      config: { label: 'Toggle Mode', textOn: 'Bật', textOff: 'Tắt' },
    } as unknown as DesignerWidget

    render(<ToggleButtonWidget widget={widget} value={0} onValueChange={onValueChange} />)
    const btn = screen.getByRole('button', { name: 'Toggle Mode' })
    expect(btn).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(btn)
    expect(onValueChange).toHaveBeenCalledWith(true)
  })

  it('RADIO with options: selects option and writes value', async () => {
    const onValueChange = vi.fn().mockResolvedValue(true)
    const widget = {
      id: 'w4',
      type: 'RADIO',
      config: {
        label: 'Mode',
        options: [
          { label: 'Auto', value: 'auto' },
          { label: 'Manual', value: 'manual' },
        ],
      },
    } as unknown as DesignerWidget

    render(<RadioWidget widget={widget} value="auto" onValueChange={onValueChange} />)
    const manualRadio = screen.getByRole('radio', { name: 'Manual' })
    expect(manualRadio).toHaveAttribute('aria-checked', 'false')

    fireEvent.click(manualRadio)
    expect(onValueChange).toHaveBeenCalledWith('manual')
  })

  it('INPUT number: validates range on Enter, alerts outOfRange, cancels on Esc', async () => {
    const onValueChange = vi.fn().mockResolvedValue(true)
    const widget = {
      id: 'w5',
      type: 'INPUT',
      config: { inputType: 'number', label: 'Set Point', min: 0, max: 100 },
    } as unknown as DesignerWidget

    render(<InputWidget widget={widget} value={50} onValueChange={onValueChange} />)
    const input = screen.getByRole('textbox', { name: 'Set Point' })
    expect(input).toHaveValue('50')

    // Enter out of range
    fireEvent.change(input, { target: { value: '150' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onValueChange).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toBeInTheDocument()

    // Valid value
    fireEvent.change(input, { target: { value: '42' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onValueChange).toHaveBeenCalledWith(42)

    // Escape cancels
    fireEvent.change(input, { target: { value: '99' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(input).toHaveValue('50')
  })

  it('INPUT text: commits on Enter or blur, cancels on Esc', async () => {
    const onValueChange = vi.fn().mockResolvedValue(true)
    const widget = {
      id: 'w6',
      type: 'INPUT',
      config: { inputType: 'text', label: 'Operator Name' },
    } as unknown as DesignerWidget

    render(<InputWidget widget={widget} value="John" onValueChange={onValueChange} />)
    const input = screen.getByRole('textbox')

    fireEvent.change(input, { target: { value: 'Jane' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onValueChange).toHaveBeenCalledWith('Jane')

    fireEvent.change(input, { target: { value: 'Jack' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(input).toHaveValue('John')
  })

  it('INPUT password: renders <input type="password"> in runtime and designer', () => {
    const onValueChange = vi.fn().mockResolvedValue(true)
    const widget = {
      id: 'w-pwd',
      type: 'INPUT',
      config: { inputType: 'password', label: 'Password' },
    } as unknown as DesignerWidget

    const { rerender } = render(<InputWidget widget={widget} value="secret" onValueChange={onValueChange} />)
    const inputRuntime = document.querySelector('input[type="password"]')
    expect(inputRuntime).toBeInTheDocument()
    expect(inputRuntime).toHaveValue('secret')

    rerender(<InputWidget widget={widget} value="secret" />)
    const inputDesigner = document.querySelector('input[type="password"]')
    expect(inputDesigner).toBeInTheDocument()
    expect(inputDesigner).toHaveAttribute('readonly')
  })

  it('SLIDER: changes locally and writes on pointerUp / blur once', async () => {
    const onValueChange = vi.fn().mockResolvedValue(true)
    const widget = {
      id: 'w7',
      type: 'SLIDER',
      config: { label: 'Pressure', min: 0, max: 100 },
    } as unknown as DesignerWidget

    render(<SliderWidget widget={widget} value={20} onValueChange={onValueChange} />)
    const slider = screen.getByRole('slider', { name: 'Pressure' })

    fireEvent.change(slider, { target: { value: '30' } })
    fireEvent.change(slider, { target: { value: '40' } })
    expect(onValueChange).not.toHaveBeenCalled()

    fireEvent.pointerUp(slider)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith(40)
  })

  it('ROCKER_BUTTON: decreases/increases clamped within limits', async () => {
    const onValueChange = vi.fn().mockResolvedValue(true)
    const widget = {
      id: 'w8',
      type: 'ROCKER_BUTTON',
      config: { label: 'Step Control', min: 0, max: 10, step: 2 },
    } as unknown as DesignerWidget

    render(<RockerButtonWidget widget={widget} value={10} onValueChange={onValueChange} />)
    const plusBtn = screen.getByRole('button', { name: 'Tăng' })
    const minusBtn = screen.getByRole('button', { name: 'Giảm' })

    expect(plusBtn).toBeDisabled()
    expect(minusBtn).not.toBeDisabled()

    fireEvent.click(minusBtn)
    expect(onValueChange).toHaveBeenCalledWith(8)
  })

  it('BUTTON momentary: pointerDown writes pressValue, pointerUp writes releaseValue', async () => {
    const onValueChange = vi.fn().mockResolvedValue(true)
    const widget = {
      id: 'w9',
      type: 'BUTTON',
      config: {
        text: 'Jog',
        behavior: 'momentary',
        pressValue: true,
        releaseValue: false,
      },
    } as unknown as DesignerWidget

    const { unmount } = render(<ButtonWidget widget={widget} onValueChange={onValueChange} />)
    const btn = screen.getByRole('button', { name: 'Jog' })

    fireEvent.pointerDown(btn, { button: 0 })
    expect(onValueChange).toHaveBeenCalledWith(true)
    expect(btn).toHaveAttribute('aria-pressed', 'true')

    fireEvent.pointerUp(btn)
    expect(onValueChange).toHaveBeenCalledWith(false)

    // Also unmount while pressed releases
    fireEvent.pointerDown(btn, { button: 0 })
    expect(onValueChange).toHaveBeenCalledWith(true)
    unmount()
    expect(onValueChange).toHaveBeenLastCalledWith(false)
  })

  it('INPUT: without binding in runtime is editable, updates draft and stores value locally', async () => {
    const { ScreenLocalValuesContext, ScreenLocalValuesStore } = await import(
      '@/features/project-code/script-host/screen-local-values'
    )
    const store = new ScreenLocalValuesStore()
    const widget = {
      id: 'input-pwd',
      name: 'passwordInput',
      type: 'INPUT',
      config: { label: 'Password', inputType: 'password' },
    } as unknown as DesignerWidget

    render(
      <ScreenLocalValuesContext.Provider value={store}>
        <InputWidget widget={widget} runtime />
      </ScreenLocalValuesContext.Provider>,
    )

    const inputEl = screen.getByLabelText('Password') as HTMLInputElement
    expect(inputEl.type).toBe('password')
    expect(inputEl.readOnly).toBe(false)

    // Typing sets draft in input and in store
    fireEvent.change(inputEl, { target: { value: 'secretPass123' } })
    expect(inputEl.value).toBe('secretPass123')
    expect(store.getValue('passwordInput')).toBe('secretPass123')
    expect(store.getValue('input-pwd')).toBe('secretPass123')

    // Blur commits to local store
    fireEvent.blur(inputEl)
    expect(store.getLocalValue('input-pwd')).toBe('secretPass123')

    // External reset (like ctx.widget().set({ value: '' })) clears draft and local value
    store.setValue('passwordInput', '')
    expect(store.getValue('passwordInput')).toBe('')
    await vi.waitFor(() => expect(inputEl.value).toBe(''))
  })
})
