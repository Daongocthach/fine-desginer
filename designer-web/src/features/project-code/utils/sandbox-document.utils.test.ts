import { afterEach, describe, expect, it, vi } from 'vitest'
import { HTML_FRAME_CHANNEL, htmlFrameDocument } from './sandbox-document.utils'

interface FrameMessage {
  type: string
  value: { id: number; name: string; value: unknown }
}

interface FineApi {
  readTag: (name: string) => unknown
  subscribe: (names: string | string[], callback: (tags: Record<string, unknown>) => void) => () => void
  writeTag: (name: string, value: unknown) => Promise<boolean>
}

/**
 * Runs the frame's own script in the test window (the window is its own
 * parent here, so messages to the page are captured from `postMessage`).
 */
function runFrame(html: string) {
  const source = htmlFrameDocument(html)
  const script = source.slice(source.indexOf('<script>') + '<script>'.length, source.lastIndexOf('</script>'))
  document.body.innerHTML = '<div id="root"></div>'
  const sent: FrameMessage[] = []
  vi.spyOn(window, 'postMessage').mockImplementation((data: unknown) => void sent.push(data as FrameMessage))
  new Function(script)()
  const post = (type: string, value: unknown) =>
    window.dispatchEvent(
      new MessageEvent('message', { data: { channel: HTML_FRAME_CHANNEL, type, value }, source: window }),
    )
  return { sent, post, fine: (window as unknown as { fine: FineApi }).fine }
}

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('htmlFrameDocument tags', () => {
  it('shows HTML samples until bound values arrive and restores samples after unbinding', () => {
    const { post } = runFrame('<span id="flow" data-value="flow">125.0</span>')
    const text = () => document.getElementById('flow')?.textContent
    post('values', {})
    expect(text()).toBe('125.0')
    post('values', { flow: 0 })
    expect(text()).toBe('0')
    post('values', { flow: null })
    expect(text()).toBe('')
    post('values', { flow: false })
    expect(text()).toBe('false')
    post('values', {})
    expect(text()).toBe('125.0')
  })

  it('fills `data-tag` elements and feeds `fine.readTag` and `fine.subscribe`', () => {
    const { post, fine } = runFrame('<span id="level" data-tag="Tank1.Level"></span>')
    const calls: Array<Record<string, unknown>> = []
    fine.subscribe(['Tank1.Level', 'Pump1.Running'], (tags) => calls.push(tags))
    expect(fine.readTag('Tank1.Level')).toBeUndefined()

    post('tags', { 'Tank1.Level': 42.5, 'Pump1.Running': true })
    post('tags', { 'Tank1.Level': 42.5, 'Pump1.Running': true })
    post('tags', { 'Tank1.Level': 50, 'Pump1.Running': true })

    expect(document.getElementById('level')?.textContent).toBe('50')
    expect(fine.readTag('Tank1.Level')).toBe(50)
    // Called again only when a subscribed value changed.
    expect(calls).toEqual([
      { 'Tank1.Level': 42.5, 'Pump1.Running': true },
      { 'Tank1.Level': 50, 'Pump1.Running': true },
    ])
  })

  it('sends `fine.writeTag` to the page and resolves with its answer', async () => {
    const { sent, post, fine } = runFrame('<div></div>')
    const result = fine.writeTag('Pump1.Start', true)
    const write = sent.find((message) => message.type === 'writeTag')
    expect(write?.value).toMatchObject({ name: 'Pump1.Start', value: true })
    post('writeResult', { id: write?.value.id, ok: true })
    await expect(result).resolves.toBe(true)
  })
})
