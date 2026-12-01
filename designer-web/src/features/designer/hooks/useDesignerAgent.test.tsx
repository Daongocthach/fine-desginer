import { act } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHookWithProviders } from '@/test/render'
import * as services from '../services'
import type { AgentStoredMessage } from '../types'
import { useAgentMessages } from './useDesignerAgent'

vi.mock('../services', () => ({ listAgentMessages: vi.fn() }))

function message(status: AgentStoredMessage['status']) {
  return { id: 'request', conversationId: 'conversation', role: 'USER', status } as AgentStoredMessage
}

afterEach(() => {
  vi.useRealTimers()
  vi.resetAllMocks()
})

describe('restoring agent work from the server', () => {
  it('polls a queued request from a fresh page until it runs and completes', async () => {
    vi.useFakeTimers()
    const list = vi.mocked(services.listAgentMessages)
    list
      .mockResolvedValueOnce([message('QUEUED')])
      .mockResolvedValueOnce([message('RUNNING')])
      .mockResolvedValue([message('DONE')])
    const hook = renderHookWithProviders(() => useAgentMessages('screen', 'project', 'conversation', true))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(hook.result.current.data?.[0].status).toBe('QUEUED')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(hook.result.current.data?.[0].status).toBe('RUNNING')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(hook.result.current.data?.[0].status).toBe('DONE')
    const calls = list.mock.calls.length
    await act(async () => {
      await vi.advanceTimersByTimeAsync(9000)
    })
    expect(list).toHaveBeenCalledTimes(calls)
    hook.unmount()
  })
})
