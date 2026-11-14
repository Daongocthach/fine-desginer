import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { WebViewWidget } from './WebViewWidget'

describe('WebViewWidget', () => {
  it('renders a sandboxed frame for an http(s) URL', () => {
    render(<WebViewWidget url="https://example.com/" runtime title="Web" />)
    const frame = screen.getByTitle('Web')
    expect(frame.getAttribute('src')).toBe('https://example.com/')
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin allow-forms')
    expect(frame.className).not.toContain('pointer-events-none')
  })

  it('turns scripts off and ignores the pointer on the design canvas', () => {
    render(<WebViewWidget url="https://example.com/" allowScripts={false} title="Web" />)
    const frame = screen.getByTitle('Web')
    expect(frame.getAttribute('sandbox')).not.toContain('allow-scripts')
    expect(frame.className).toContain('pointer-events-none')
  })

  it('never loads javascript: or empty URLs', () => {
    const { container, rerender } = render(<WebViewWidget url="javascript:alert(1)" runtime />)
    expect(container.querySelector('iframe')).toBeNull()
    rerender(<WebViewWidget url="" runtime />)
    expect(container.querySelector('iframe')).toBeNull()
  })
})
