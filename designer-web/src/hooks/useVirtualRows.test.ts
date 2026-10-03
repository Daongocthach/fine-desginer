import { act, renderHook } from '@testing-library/react'
import type { UIEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useVirtualRows } from './useVirtualRows'

const fixed = () => 40

describe('useVirtualRows', () => {
  it('renders only the rows near the viewport of a 100k-row list', () => {
    const { result } = renderHook(() =>
      useVirtualRows({ count: 100_000, rowHeight: fixed, overscan: 2, fallbackHeight: 400 }),
    )
    expect(result.current.totalHeight).toBe(4_000_000)
    // 400 px / 40 px = rows 0..10, plus 2 overscan below.
    expect(result.current.rows.map((row) => row.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    expect(result.current.rows[3]).toEqual({ index: 3, top: 120, height: 40 })
  })

  it('follows the scroll position, once per animation frame', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] })
    const { result } = renderHook(() =>
      useVirtualRows({ count: 100_000, rowHeight: fixed, overscan: 0, fallbackHeight: 400 }),
    )
    const scroll = (scrollTop: number) =>
      result.current.onScroll({ currentTarget: { scrollTop } } as unknown as UIEvent<HTMLElement>)
    act(() => {
      scroll(1_000)
      scroll(2_000_000)
      vi.runAllTimers()
    })
    expect(result.current.rows[0].index).toBe(50_000)
    expect(result.current.rows.at(-1)?.index).toBe(50_010)
    vi.useRealTimers()
  })

  it('supports mixed row heights and clamps past the end of a shorter list', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] })
    const height = (index: number) => (index % 10 === 0 ? 36 : 40)
    const { result, rerender } = renderHook(
      ({ count }) => useVirtualRows({ count, rowHeight: height, overscan: 0, fallbackHeight: 100 }),
      { initialProps: { count: 1_000 } },
    )
    // 100 rows of 36 px and 900 of 40 px.
    expect(result.current.totalHeight).toBe(100 * 36 + 900 * 40)
    act(() => {
      result.current.onScroll({ currentTarget: { scrollTop: 30_000 } } as unknown as UIEvent<HTMLElement>)
      vi.runAllTimers()
    })
    // 5 rows (196 px) in a 100 px viewport: the offset is clamped to the end of the list.
    rerender({ count: 5 })
    expect(result.current.rows.map((row) => row.index)).toEqual([2, 3, 4])
    vi.useRealTimers()
  })
})
