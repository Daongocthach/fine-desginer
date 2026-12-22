import { createRef } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { RestResponseResizer } from './RestResponseResizer'

function setup(percent = 40, containerHeight = 500) {
  const onResize = vi.fn()
  const containerRef = createRef<HTMLDivElement>()
  const utils = render(
    <div ref={containerRef}>
      <RestResponseResizer
        percent={percent}
        minPercent={15}
        maxPercent={85}
        defaultPercent={40}
        containerRef={containerRef}
        label="Resize response"
        onResize={onResize}
      />
    </div>,
  )
  if (containerRef.current) {
    vi.spyOn(containerRef.current, 'getBoundingClientRect').mockReturnValue({
      width: 800,
      height: containerHeight,
      top: 0,
      left: 0,
      bottom: containerHeight,
      right: 800,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })
  }
  const separator = screen.getByRole('separator', { name: 'Resize response' })
  return { ...utils, separator, onResize }
}

describe('RestResponseResizer', () => {
  it('increases percent when dragged up and decreases when dragged down', () => {
    const { separator, onResize } = setup(40, 500)

    fireEvent.pointerDown(separator, { button: 0, pointerId: 1, clientY: 300 })
    // Drag up 100px out of 500px => +20% (40% -> 60%)
    fireEvent.pointerMove(separator, { pointerId: 1, clientY: 200 })
    expect(onResize).toHaveBeenLastCalledWith(60)

    // Drag down 100px from start => -20% (40% -> 20%)
    fireEvent.pointerMove(separator, { pointerId: 1, clientY: 400 })
    expect(onResize).toHaveBeenLastCalledWith(20)

    fireEvent.pointerUp(separator, { pointerId: 1 })
  })

  it('clamps resized percent within minPercent and maxPercent', () => {
    const { separator, onResize } = setup(40, 500)

    fireEvent.pointerDown(separator, { button: 0, pointerId: 1, clientY: 300 })
    fireEvent.pointerMove(separator, { pointerId: 1, clientY: -500 })
    expect(onResize).toHaveBeenLastCalledWith(85)

    fireEvent.pointerMove(separator, { pointerId: 1, clientY: 1000 })
    expect(onResize).toHaveBeenLastCalledWith(15)
  })

  it('supports keyboard resizing and double-click reset', () => {
    const { separator, onResize } = setup(40, 500)

    fireEvent.keyDown(separator, { key: 'ArrowUp' })
    expect(onResize).toHaveBeenLastCalledWith(45)

    fireEvent.keyDown(separator, { key: 'ArrowDown' })
    expect(onResize).toHaveBeenLastCalledWith(35)

    fireEvent.keyDown(separator, { key: 'Home' })
    expect(onResize).toHaveBeenLastCalledWith(15)

    fireEvent.keyDown(separator, { key: 'End' })
    expect(onResize).toHaveBeenLastCalledWith(85)

    fireEvent.doubleClick(separator)
    expect(onResize).toHaveBeenLastCalledWith(40)
  })
})
