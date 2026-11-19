import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { WebViewWidget } from './WebViewWidget'

describe('WebViewWidget', () => {
  it('shows the page on the whole monitor from the full-screen button (runtime only)', () => {
    const { rerender } = render(<WebViewWidget url="https://example.com/" fullscreenButton title="Web" />)
    expect(screen.queryByRole('button')).toBeNull()
    rerender(<WebViewWidget url="https://example.com/" fullscreenButton runtime title="Web" />)
    const button = screen.getByRole('button', { name: 'Toàn màn hình' })
    const host = button.parentElement as HTMLElement
    const request = vi.fn(() => Promise.resolve())
    host.requestFullscreen = request
    fireEvent.click(button)
    expect(request).toHaveBeenCalledOnce()
    expect(host.contains(screen.getByTitle('Web'))).toBe(true)
  })

  it('has no full-screen button unless the widget asks for one', () => {
    render(<WebViewWidget url="https://example.com/" runtime title="Web" />)
    expect(screen.queryByRole('button')).toBeNull()
  })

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

  it('keeps every kept page loaded and shows only the current one', () => {
    const a = 'https://a.example/'
    const b = 'https://b.example/'
    const { container, rerender } = render(<WebViewWidget url={a} keepUrls={[a]} runtime title="Web" />)
    const frameA = container.querySelector(`iframe[src="${a}"]`)
    rerender(<WebViewWidget url={b} keepUrls={[a, b]} runtime title="Web" />)
    // The first page's frame is the same element (not reloaded), now hidden.
    expect(container.querySelector(`iframe[src="${a}"]`)).toBe(frameA)
    expect(frameA?.className).toContain('invisible')
    expect(screen.getByTitle('Web').getAttribute('src')).toBe(b)

    rerender(<WebViewWidget url="" keepUrls={[a, b]} runtime title="Web" />)
    expect(container.querySelectorAll('iframe.invisible')).toHaveLength(2)
    expect(container.textContent).toBe('')

    rerender(<WebViewWidget url={a} keepUrls={[a]} runtime title="Web" />)
    expect(container.querySelectorAll('iframe')).toHaveLength(1)
    expect(container.querySelector('iframe')).toBe(frameA)
    expect(frameA?.className).not.toContain('invisible')
  })

  it('forwards the runtime language to kept pages only when asked', () => {
    const a = 'http://localhost:9003/'
    const { container, rerender } = render(<WebViewWidget url={a} keepUrls={[a]} locale="en" runtime />)
    expect(container.querySelector('iframe')?.getAttribute('src')).toBe(a)
    rerender(<WebViewWidget url={a} keepUrls={[a]} forwardLocale locale="en" runtime />)
    expect(container.querySelector('iframe')?.getAttribute('src')).toBe(a + '?lang=en')
    rerender(<WebViewWidget url={a} keepUrls={[a]} forwardLocale locale="zh-CN" runtime />)
    expect(container.querySelectorAll('iframe')).toHaveLength(1)
    expect(container.querySelector('iframe')?.getAttribute('src')).toBe(a + '?lang=zh-CN')
  })
})
