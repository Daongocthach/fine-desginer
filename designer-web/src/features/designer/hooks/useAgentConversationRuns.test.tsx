import { act, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { deferred, renderHookWithProviders } from '@/test/render'
import * as services from '../services'
import type { AgentChatInput, AgentChatResponse } from '../types'
import { useAgentConversationRuns, type AgentTask } from './useAgentConversationRuns'

vi.mock('../services', () => ({
  sendDesignerAgentChat: vi.fn(),
  cancelDesignerAgentChat: vi.fn(),
}))

const send = vi.mocked(services.sendDesignerAgentChat)
const cancelChat = vi.mocked(services.cancelDesignerAgentChat)

function task(conversationId: string, id: string): AgentTask {
  return { id, conversationId, mode: 'discuss', content: id, files: [], imageNames: [] }
}

function reply(messageId: string): AgentChatResponse {
  return { kind: 'message', messageId, message: 'ok', readyToDesign: false, revision: 1 }
}

function setup() {
  const onResult = vi.fn()
  const onSettled = vi.fn()
  const hook = renderHookWithProviders(() =>
    useAgentConversationRuns({
      screenId: 'screen-1',
      ready: true,
      fallbackError: 'failed',
      buildInput: async (item) => ({ conversationId: item.conversationId, requestId: item.id }) as AgentChatInput,
      onResult,
      onSettled,
    }),
  )
  return { ...hook, onResult, onSettled }
}

describe('useAgentConversationRuns', () => {
  afterEach(() => vi.clearAllMocks())

  it('runs different conversations in parallel and one request at a time per conversation', async () => {
    const pending = new Map<string, ReturnType<typeof deferred<AgentChatResponse>>>()
    send.mockImplementation((_screenId, input) => {
      const next = deferred<AgentChatResponse>()
      pending.set(input.requestId, next)
      return next.promise
    })
    const { result, onResult } = setup()

    act(() => {
      result.current.enqueue(task('a', 'a1'))
      result.current.enqueue(task('a', 'a2'))
      result.current.enqueue(task('b', 'b1'))
    })

    await waitFor(() => expect(send).toHaveBeenCalledTimes(2))
    expect(send.mock.calls.map(([, input]) => input.requestId).sort()).toEqual(['a1', 'b1'])
    expect(result.current.runs.a.queue.map((item) => item.id)).toEqual(['a2'])

    await act(async () => pending.get('a1')!.resolve(reply('m1')))
    await waitFor(() => expect(send).toHaveBeenCalledTimes(3))
    expect(send.mock.calls[2][1].requestId).toBe('a2')
    expect(onResult).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1' }), reply('m1'))
    // b1 is still running while a moved on.
    expect(result.current.runs.b.active?.id).toBe('b1')

    await act(async () => {
      pending.get('a2')!.resolve(reply('m2'))
      pending.get('b1')!.resolve(reply('m3'))
    })
    await waitFor(() => {
      expect(result.current.runs.a.active).toBeUndefined()
      expect(result.current.runs.b.active).toBeUndefined()
    })
  })

  it('keeps a request that failed before being stored and reports its error', async () => {
    send.mockRejectedValueOnce(new Error('Không kết nối được 9Router.'))
    const { result, onSettled } = setup()

    act(() => result.current.enqueue(task('a', 'a1')))

    await waitFor(() => expect(result.current.runs.a.error).toBe('Không kết nối được 9Router.'))
    await waitFor(() => expect(result.current.runs.a.active).toBeUndefined())
    expect(result.current.runs.a.failed.map((item) => item.id)).toEqual(['a1'])
    expect(onSettled).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1' }))
  })

  it('cancels only the running request of the given conversation', async () => {
    cancelChat.mockResolvedValue({ cancelled: true })
    send.mockImplementation(
      (_screenId, _input, signal) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
        }),
    )
    const { result } = setup()

    act(() => {
      result.current.enqueue(task('a', 'a1'))
      result.current.enqueue(task('b', 'b1'))
    })
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2))

    act(() => result.current.cancel('a'))

    await waitFor(() => expect(cancelChat).toHaveBeenCalled())
    await waitFor(() => expect(result.current.runs.a.active).toBeUndefined())
    expect(cancelChat).toHaveBeenCalledWith('screen-1', 'a1', expect.any(AbortSignal))
    expect(result.current.runs.a.error).toBe('')
    expect(result.current.runs.b.active?.id).toBe('b1')
  })
})
