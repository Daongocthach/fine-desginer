import { act, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, deferred, renderHookWithProviders } from '@/test/render'
import * as services from '../services'
import type { AgentChatInput, AgentChatResponse } from '../types'
import { useAgentConversationRuns, type AgentTask } from './useAgentConversationRuns'

vi.mock('../services', () => ({
  sendDesignerAgentChat: vi.fn(),
  cancelDesignerAgentChat: vi.fn(),
}))

const send = vi.mocked(services.sendDesignerAgentChat)
const cancelChat = vi.mocked(services.cancelDesignerAgentChat)

function task(conversationId: string, id: string, screenId = 'screen-1'): AgentTask {
  return { id, conversationId, screenId, mode: 'discuss', content: id, files: [], imageNames: [] }
}

function reply(messageId: string): AgentChatResponse {
  return { kind: 'message', messageId, message: 'ok', readyToDesign: false, revision: 1 }
}

function setup(queryClient = createTestQueryClient(), screenId = 'screen-1', projectId = 'project-1') {
  const onResult = vi.fn()
  const onSettled = vi.fn()
  const hook = renderHookWithProviders(
    () =>
      useAgentConversationRuns({
        screenId,
        projectId,
        ready: true,
        fallbackError: 'failed',
        buildInput: async (item) => ({ conversationId: item.conversationId, requestId: item.id }) as AgentChatInput,
        onResult,
        onSettled,
      }),
    { queryClient },
  )
  return { ...hook, onResult, onSettled }
}

describe('useAgentConversationRuns', () => {
  afterEach(() => vi.clearAllMocks())

  it('keeps the requests of a project while the user moves to another of its screens', async () => {
    const client = createTestQueryClient()
    const answer = deferred<AgentChatResponse>()
    send.mockImplementationOnce((_screenId, _input, _signal, accepted) => {
      accepted?.()
      return answer.promise
    })
    const first = setup(client)
    act(() => first.result.current.enqueue(task('a', 'a1')))
    await waitFor(() => expect(first.result.current.runs.a?.active?.id).toBe('a1'))
    first.unmount()

    const next = setup(client, 'screen-2')
    expect(next.result.current.runs.a?.active?.id).toBe('a1')
    // The request is sent from (and designs) the screen it was written on.
    expect(send.mock.calls[0][0]).toBe('screen-1')
    await act(async () => answer.resolve(reply('m1')))
    await waitFor(() => expect(next.result.current.runs.a.active).toBeUndefined())
  })

  it('hands the entire queue to the server immediately and presents replies in order', async () => {
    const pending = new Map<string, ReturnType<typeof deferred<AgentChatResponse>>>()
    send.mockImplementation((_screenId, input, _signal, accepted) => {
      accepted?.()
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

    await waitFor(() => expect(send).toHaveBeenCalledTimes(3))
    await waitFor(() => expect(result.current.runs.a.active?.id).toBe('a1'))
    expect(send.mock.calls.map(([, input]) => input.requestId).sort()).toEqual(['a1', 'a2', 'b1'])
    expect(result.current.runs.a.queue.map((item) => item.id)).toEqual(['a2'])

    await act(async () => pending.get('a1')!.resolve(reply('m1')))
    await waitFor(() => expect(send).toHaveBeenCalledTimes(3))
    await waitFor(() => expect(result.current.runs.a.active?.id).toBe('a2'))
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

  it('keeps running and restores progress after switching screens, then advances the queue', async () => {
    const client = createTestQueryClient()
    const firstReply = deferred<AgentChatResponse>()
    const secondReply = deferred<AgentChatResponse>()
    send
      .mockImplementationOnce((_screenId, _input, _signal, accepted) => {
        accepted?.()
        return firstReply.promise
      })
      .mockImplementationOnce((_screenId, _input, _signal, accepted) => {
        accepted?.()
        return secondReply.promise
      })
    const first = setup(client)
    act(() => {
      first.result.current.enqueue(task('a', 'a1'))
      first.result.current.enqueue(task('a', 'a2'))
    })
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(first.result.current.runs.a.active?.id).toBe('a1'))
    const signal = send.mock.calls[0][2]
    first.unmount()
    expect(signal?.aborted).toBe(false)
    expect(cancelChat).not.toHaveBeenCalled()

    const other = setup(client, 'screen-9', 'project-2')
    expect(other.result.current.runs).toEqual({})
    await act(async () => firstReply.resolve(reply('m1')))
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2))
    expect(first.onResult).not.toHaveBeenCalled()
    expect(first.onSettled).toHaveBeenCalled()

    const returned = setup(client)
    expect(returned.result.current.runs.a.active?.id).toBe('a2')
    expect(returned.result.current.runs.a.unread).toBe(true)
    await act(async () => secondReply.resolve(reply('m2')))
    await waitFor(() => expect(returned.result.current.runs.a.active).toBeUndefined())
    expect(cancelChat).not.toHaveBeenCalled()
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

    await waitFor(() => expect(result.current.runs.a.active?.id).toBe('a1'))
    act(() => result.current.cancel('a'))

    await waitFor(() => expect(cancelChat).toHaveBeenCalled())
    await waitFor(() => expect(result.current.runs.a.active).toBeUndefined())
    expect(cancelChat).toHaveBeenCalledWith('screen-1', 'a1', expect.any(AbortSignal))
    expect(result.current.runs.a.error).toBe('')
    expect(result.current.runs.b.active?.id).toBe('b1')
  })
})
