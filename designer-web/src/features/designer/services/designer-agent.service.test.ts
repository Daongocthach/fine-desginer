import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/services/api'
import type { AgentChatInput } from '../types'
import { sendDesignerAgentChat } from './designer-agent.service'

vi.mock('@/services/api', () => ({ api: { post: vi.fn(), get: vi.fn() } }))

const input = { requestId: 'request', conversationId: 'conversation' } as AgentChatInput
const response = { kind: 'message', messageId: 'reply', message: 'done', readyToDesign: false, revision: 1 }

afterEach(() => {
  vi.useRealTimers()
  vi.resetAllMocks()
})

describe('server-owned agent jobs', () => {
  it('acknowledges submission and polls queued work without submitting it again', async () => {
    vi.useFakeTimers()
    vi.mocked(api.post).mockResolvedValue({ requestId: 'request' })
    vi.mocked(api.get)
      .mockResolvedValueOnce({ status: 'QUEUED' })
      .mockResolvedValueOnce({ status: 'RUNNING' })
      .mockResolvedValueOnce({ status: 'DONE', result: response })
    const accepted = vi.fn()
    const pending = sendDesignerAgentChat('screen', input, undefined, accepted)
    await vi.advanceTimersByTimeAsync(3000)
    await expect(pending).resolves.toEqual(response)
    expect(accepted).toHaveBeenCalledOnce()
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/designer-agent/screens/screen/chat/jobs', input, {
      signal: undefined,
    })
    expect(api.get).toHaveBeenCalledTimes(3)
  })

  it('stops observing on disconnect without sending a server cancellation', async () => {
    vi.useFakeTimers()
    vi.mocked(api.post).mockResolvedValue({ requestId: 'request' })
    vi.mocked(api.get).mockResolvedValue({ status: 'RUNNING' })
    const controller = new AbortController()
    const pending = sendDesignerAgentChat('screen', input, controller.signal)
    const rejected = expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    await vi.advanceTimersByTimeAsync(0)
    controller.abort()
    await rejected
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('reports a persisted failure', async () => {
    vi.mocked(api.post).mockResolvedValue({ requestId: 'request' })
    vi.mocked(api.get).mockResolvedValue({ status: 'FAILED', error: 'provider unavailable' })
    await expect(sendDesignerAgentChat('screen', input)).rejects.toThrow('provider unavailable')
  })
})
