import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ScriptHostController } from '@/features/project-code/script-host/script-host'
import { ScriptHostContext } from '@/features/project-code/script-host/script-host.context'
import { deferred, renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '../types'
import { WidgetRenderer } from './WidgetRenderer'

function textWidget(
  actions: DesignerWidget['actions'],
  config: DesignerWidget['config'] = { text: 'Ready' },
): DesignerWidget {
  return {
    id: 'w1',
    type: 'TEXT',
    name: 'Status',
    x: 0,
    y: 0,
    width: 100,
    height: 30,
    rotation: 0,
    zIndex: 0,
    config,
    actions,
  }
}

afterEach(() => {
  document.querySelectorAll('iframe').forEach((frame) => frame.remove())
  vi.restoreAllMocks()
})

describe('WidgetRenderer action chains', () => {
  const chain: DesignerWidget['actions'] = [
    { event: 'CLICK', action: 'NAVIGATE_SCREEN', target: 'screen-2', sortOrder: 1 },
    { event: 'CLICK', action: 'WRITE_TAG', target: 'tag-1', config: { mode: 'set', value: 1 }, sortOrder: 0 },
  ]

  it('CLICK [WRITE_TAG, NAVIGATE]: navigates only after the write finished', async () => {
    const write = deferred<boolean>()
    const onWriteTag = vi.fn(() => write.promise)
    const onNavigate = vi.fn()
    renderWithProviders(
      <WidgetRenderer runtime widget={textWidget(chain)} onWriteTag={onWriteTag} onNavigate={onNavigate} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Status/ }))
    await vi.waitFor(() => expect(onWriteTag).toHaveBeenCalledWith('tag-1', 1))
    expect(onNavigate).not.toHaveBeenCalled()
    await act(async () => write.resolve(true))
    await vi.waitFor(() => expect(onNavigate).toHaveBeenCalledWith('screen-2'))
  })

  it('a failed write stops the chain: no navigation', async () => {
    const onWriteTag = vi.fn(() => Promise.resolve(false))
    const onNavigate = vi.fn()
    renderWithProviders(
      <WidgetRenderer runtime widget={textWidget(chain)} onWriteTag={onWriteTag} onNavigate={onNavigate} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Status/ }))
    await vi.waitFor(() => expect(onWriteTag).toHaveBeenCalled())
    await act(async () => Promise.resolve())
    expect(onNavigate).not.toHaveBeenCalled()
  })

  it('the design canvas (not runtime) never runs actions', () => {
    const onNavigate = vi.fn()
    renderWithProviders(<WidgetRenderer widget={textWidget(chain)} onNavigate={onNavigate} />)
    expect(screen.queryByRole('button', { name: /Status/ })).toBeNull()
  })

  it('a TEXT widget with RUN_SCRIPT changes its text with setText, without a frame of its own', async () => {
    const host = new ScriptHostController({
      mode: 'live',
      screen: { id: 'screen', name: 'Main' },
      getAssets: () => [{ id: 'script', name: 'status.js', kind: 'SCRIPT', source: 'export function show(ctx) {}' }],
      getBridge: () => null,
    })
    const widget = textWidget([
      { event: 'LOAD', action: 'RUN_SCRIPT', config: { assetId: 'script', function: 'show' } },
    ])
    const { container } = renderWithProviders(
      <ScriptHostContext.Provider value={host}>
        <WidgetRenderer runtime widget={widget} />
      </ScriptHostContext.Provider>,
    )
    // LOAD ran the script: the host frame (outside the widget) got the run.
    const frame = document.querySelector<HTMLIFrameElement>('iframe[data-script-host]')
    expect(frame).not.toBeNull()
    const posted: Array<Record<string, unknown>> = []
    vi.spyOn(frame!.contentWindow!, 'postMessage').mockImplementation((message: unknown) => {
      posted.push(message as Record<string, unknown>)
    })
    const fromFrame = (data: Record<string, unknown>) =>
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { channel: 'fine-script', ...data },
          origin: 'null',
          source: frame!.contentWindow,
        }),
      )
    fromFrame({ type: 'ready' })
    const run = posted.find((message) => message.type === 'run')!
    expect(run).toMatchObject({ fn: 'show', ctx: { event: { type: 'LOAD' }, widget: { id: 'w1', name: 'Status' } } })
    act(() => fromFrame({ type: 'notify', callId: run.callId, op: 'setText', args: ['Pump running'] }))
    expect(await screen.findByText('Pump running')).toBeInTheDocument()
    expect(container.querySelector('iframe')).toBeNull()
    host.dispose()
  })
})
