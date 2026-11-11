import { act, renderHook } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import {
  ScreenLocalValuesContext,
  ScreenLocalValuesStore,
} from '@/features/project-code/script-host/screen-local-values'
import type { DesignerWidget } from '../types'
import { useWidgetEvents } from './useWidgetEvents'

const widget = {
  id: 'pwd',
  type: 'INPUT',
  name: 'passwordInput',
  x: 0,
  y: 0,
  width: 100,
  height: 40,
  rotation: 0,
  zIndex: 0,
  config: {},
  actions: [
    { event: 'KEY', action: 'NAVIGATE_SCREEN', target: 'home', config: { key: 'Enter' } },
    { event: 'KEY', action: 'NAVIGATE_SCREEN', target: 'help', config: { key: 'F1' } },
    { event: 'CLICK', action: 'NAVIGATE_SCREEN', target: 'click' },
  ],
} as DesignerWidget

function setup(options: { runtime?: boolean; disabled?: boolean; store?: ScreenLocalValuesStore } = {}) {
  const onNavigate = vi.fn()
  const store = options.store ?? new ScreenLocalValuesStore()
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(ScreenLocalValuesContext.Provider, { value: store }, children)
  const { result } = renderHook(
    () =>
      useWidgetEvents({
        widget,
        runtime: options.runtime ?? true,
        disabled: options.disabled ?? false,
        widgetName: 'passwordInput',
        boundValues: {},
        widgetConfirms: false,
        requestWrite: () => Promise.resolve(true),
        onNavigate,
      }),
    { wrapper },
  )
  return { events: result.current, onNavigate, store }
}

describe('useWidgetEvents KEY', () => {
  it('runs only the actions whose config.key is the pressed key', async () => {
    const { events, onNavigate } = setup()
    expect(events.chains.KEY).toHaveLength(2)
    events.dispatchKey('Enter')
    await vi.waitFor(() => expect(onNavigate).toHaveBeenCalledWith('home'))
    expect(onNavigate).toHaveBeenCalledTimes(1)
  })

  it('ignores keys without actions, and does nothing outside runtime or when disabled', async () => {
    const { events, onNavigate } = setup()
    events.dispatchKey('Escape')
    setup({ runtime: false }).events.dispatchKey('Enter')
    setup({ disabled: true }).events.dispatchKey('Enter')
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(onNavigate).not.toHaveBeenCalled()
  })

  it('waits for the typed value to be saved, and the chain reads that value', async () => {
    const { events, onNavigate, store } = setup()
    let finishSave: () => void = () => undefined
    const saved = new Promise<void>((resolve) => {
      finishSave = resolve
    })
    const seen: unknown[] = []
    onNavigate.mockImplementation(() => seen.push(store.getValue('pwd')))
    events.dispatchKey('Enter', { value: 'secret', saved })
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(onNavigate).not.toHaveBeenCalled()
    await act(async () => finishSave())
    await vi.waitFor(() => expect(onNavigate).toHaveBeenCalledWith('home'))
    expect(seen).toEqual(['secret'])
    // The typed value is only visible during the chain.
    expect(store.getValue('pwd')).toBe('')
  })
})
