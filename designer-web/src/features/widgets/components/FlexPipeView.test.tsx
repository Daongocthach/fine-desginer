import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FlexPipeView } from './FlexPipeView'

describe('FlexPipeView', () => {
  it('draws the pipe at the frame size and animates the flow', () => {
    const { container } = render(
      <FlexPipeView config={{ pipeShape: 'lr', flowAnimation: 'dash' }} width={300} height={30} alt="Pipe" />,
    )
    const svg = container.querySelector('svg')!
    expect(svg.getAttribute('viewBox')).toBe('0 0 300 30')
    expect(svg.dataset.flowing).toBe('true')
    expect(container.querySelector('animate[attributeName="stroke-dashoffset"]')).not.toBeNull()
  })

  it('moves arrows and bubbles along every run of a tee', () => {
    const { container } = render(
      <FlexPipeView config={{ pipeShape: 'lrb', flowAnimation: 'arrows' }} width={160} height={96} alt="Tee" />,
    )
    const paths = new Set([...container.querySelectorAll('animateMotion')].map((node) => node.getAttribute('path')))
    expect(paths.size).toBe(3)
  })

  it('reverses the flow', () => {
    const { container } = render(
      <FlexPipeView config={{ pipeShape: 'lr', flowReverse: true }} width={200} height={30} alt="Pipe" />,
    )
    expect(Number(container.querySelector('animate')!.getAttribute('to'))).toBeGreaterThan(0)
  })

  it('shows no animation when the flow is stopped, off or forced off', () => {
    const stopped = render(<FlexPipeView config={{ flowing: false }} width={200} height={30} alt="Pipe" />)
    expect(stopped.container.querySelector('animate, animateMotion')).toBeNull()
    const none = render(<FlexPipeView config={{ flowAnimation: 'none' }} width={200} height={30} alt="Pipe" />)
    expect(none.container.querySelector('animate, animateMotion')).toBeNull()
    const forced = render(<FlexPipeView config={{}} width={200} height={30} alt="Pipe" stopped />)
    expect(forced.container.querySelector('svg')!.dataset.flowing).toBe('false')
  })

  it('keeps the light sweep inside the bore with a mask', () => {
    const { container } = render(
      <FlexPipeView config={{ pipeShape: 'rb', flowAnimation: 'shine' }} width={96} height={96} alt="Elbow" />,
    )
    expect(container.querySelector('mask')).not.toBeNull()
  })
})
