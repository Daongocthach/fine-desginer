import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useKeyboardShortcuts } from './useKeyboardShortcuts'

function pressCopy() {
  const event = new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true, cancelable: true })
  document.body.dispatchEvent(event)
  return event
}

describe('useKeyboardShortcuts copy', () => {
  afterEach(() => {
    window.getSelection()?.removeAllRanges()
    document.body.innerHTML = ''
  })

  it('copies widgets when no text is selected', () => {
    const onCopy = vi.fn()
    renderHook(() => useKeyboardShortcuts({ onCopy }))
    expect(pressCopy().defaultPrevented).toBe(true)
    expect(onCopy).toHaveBeenCalledTimes(1)
  })

  it('leaves selected page text to the browser copy', () => {
    const onCopy = vi.fn()
    renderHook(() => useKeyboardShortcuts({ onCopy }))
    const reply = document.createElement('p')
    reply.textContent = 'Đã tạo màn hình statistics.'
    document.body.appendChild(reply)
    const range = document.createRange()
    range.selectNodeContents(reply)
    window.getSelection()?.addRange(range)
    expect(pressCopy().defaultPrevented).toBe(false)
    expect(onCopy).not.toHaveBeenCalled()
  })
})
