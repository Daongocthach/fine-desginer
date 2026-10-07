import { act, fireEvent, renderHook, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderHookWithProviders } from '@/test/render'
import { useWidgetWriteGuard } from '../hooks/useWidgetWriteGuard'
import { WidgetWriteGuardProvider } from './WidgetWriteGuardProvider'

function renderGuard() {
  const view = renderHook(() => useWidgetWriteGuard(), { wrapper: WidgetWriteGuardProvider })
  return { ...view, requestWrite: (...args: Parameters<typeof view.result.current>) => view.result.current(...args) }
}

describe('WidgetWriteGuardProvider', () => {
  it('grants writes without a provider', async () => {
    const { result } = renderHookWithProviders(() => useWidgetWriteGuard())
    await expect(result.current({ name: 'Pump', value: 1, confirm: true })).resolves.toBe(true)
  })

  it('grants writes that need no confirmation without a dialog', async () => {
    const { requestWrite } = renderGuard()
    await expect(requestWrite({ name: 'Pump', value: 1 })).resolves.toBe(true)
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('asks with the default text and resolves true on confirm', async () => {
    const { requestWrite } = renderGuard()
    let result: Promise<boolean> = Promise.resolve(false)
    act(() => {
      result = requestWrite({ name: 'Bơm 1', value: 5, confirm: true })
    })
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
    expect(screen.getByText('Xác nhận ghi giá trị')).toBeInTheDocument()
    expect(screen.getByText('Ghi giá trị 5 cho Bơm 1?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ghi' }))
    await expect(result).resolves.toBe(true)
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  })

  it('shows the custom message and resolves false on cancel', async () => {
    const { requestWrite } = renderGuard()
    let result: Promise<boolean> = Promise.resolve(true)
    act(() => {
      result = requestWrite({ name: 'Van', value: true, confirm: true, message: 'Mở van xả?' })
    })
    expect(await screen.findByText('Mở van xả?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Huỷ' }))
    await expect(result).resolves.toBe(false)
  })

  it('cancels the open question when a new one arrives', async () => {
    const { requestWrite } = renderGuard()
    let first: Promise<boolean> = Promise.resolve(true)
    let second: Promise<boolean> = Promise.resolve(false)
    act(() => {
      first = requestWrite({ name: 'A', value: 1, confirm: true })
    })
    act(() => {
      second = requestWrite({ name: 'B', value: 2, confirm: true })
    })
    await expect(first).resolves.toBe(false)
    expect(await screen.findByText('Ghi giá trị 2 cho B?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ghi' }))
    await expect(second).resolves.toBe(true)
  })

  it('cancels the open question on unmount', async () => {
    const { unmount, requestWrite } = renderGuard()
    let result: Promise<boolean> = Promise.resolve(true)
    act(() => {
      result = requestWrite({ name: 'A', value: 1, confirm: true })
    })
    unmount()
    await expect(result).resolves.toBe(false)
  })
})
