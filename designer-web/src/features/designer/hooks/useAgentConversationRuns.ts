import { useCallback, useEffect, useRef, useState } from 'react'
import { useStableCallback } from '@/hooks/useStableCallback'
import type { AgentChatInput, AgentChatMode, AgentChatResponse } from '../types'
import { useAgentChat, useCancelAgentChat } from './useDesignerAgent'

/** A request waiting or running in one conversation. Its id is also the stored message id. */
export interface AgentTask {
  id: string
  conversationId: string
  mode: AgentChatMode
  approvedPlanId?: string
  content: string
  files: File[]
  imageNames: string[]
  /** Widgets selected when the message was sent; the canvas selection at start when absent. */
  selection?: string[]
}

/** Requests of one conversation; each conversation runs one at a time, conversations run in parallel. */
export interface ConversationRun {
  queue: AgentTask[]
  active?: AgentTask
  phase: 'preparing' | 'responding'
  cancelling: boolean
  error: string
  /** Requests that failed before the server stored them. */
  failed: AgentTask[]
  /** A reply arrived while another conversation was open. */
  unread: boolean
}

const EMPTY_RUN: ConversationRun = {
  queue: [],
  phase: 'preparing',
  cancelling: false,
  error: '',
  failed: [],
  unread: false,
}

function isAbortError(error: unknown) {
  return error instanceof DOMException
    ? error.name === 'AbortError'
    : error instanceof Error && error.name === 'AbortError'
}

interface UseAgentConversationRunsOptions {
  screenId: string
  /** Queued requests start only while this is true (editable, saved, not applying). */
  ready: boolean
  /** Builds the request body when the task starts (current draft, images, settings). */
  buildInput: (task: AgentTask, signal: AbortSignal) => Promise<AgentChatInput>
  /** Called after the server answered, before the task stops showing as running. */
  onResult: (task: AgentTask, result: AgentChatResponse) => Promise<void> | void
  /** Called once a task ended in any way, before it stops showing as running (refresh stored messages). */
  onSettled: (task: AgentTask) => Promise<void> | void
  fallbackError: string
}

export function useAgentConversationRuns({
  screenId,
  ready,
  buildInput,
  onResult,
  onSettled,
  fallbackError,
}: UseAgentConversationRunsOptions) {
  const chat = useAgentChat(screenId)
  const { mutate: cancelRequest, mutateAsync: cancelRequestAsync } = useCancelAgentChat(screenId)
  const [runs, setRuns] = useState<Record<string, ConversationRun>>({})
  const runsRef = useRef(runs)
  const controllersRef = useRef(new Map<string, AbortController>())
  const cancelPromisesRef = useRef(new Map<string, Promise<unknown>>())
  const cancelRequestRef = useRef(cancelRequest)

  useEffect(() => {
    cancelRequestRef.current = cancelRequest
  }, [cancelRequest])

  const update = useCallback((conversationId: string, change: (run: ConversationRun) => ConversationRun) => {
    const next = { ...runsRef.current, [conversationId]: change(runsRef.current[conversationId] ?? EMPTY_RUN) }
    runsRef.current = next
    setRuns(next)
  }, [])

  const runTask = useStableCallback(async (task: AgentTask) => {
    const { conversationId } = task
    const controller = new AbortController()
    controllersRef.current.set(conversationId, controller)
    update(conversationId, (run) => ({ ...run, active: task, phase: 'preparing', cancelling: false, error: '' }))
    try {
      const input = await buildInput(task, controller.signal)
      controller.signal.throwIfAborted()
      update(conversationId, (run) => ({ ...run, phase: 'responding' }))
      const result = await chat.mutateAsync({ input, signal: controller.signal })
      controller.signal.throwIfAborted()
      await onResult(task, result)
    } catch (error) {
      if (!isAbortError(error) && !controller.signal.aborted) {
        update(conversationId, (run) => ({
          ...run,
          error: error instanceof Error ? error.message : fallbackError,
          failed: [...run.failed, task],
        }))
      }
    } finally {
      await Promise.resolve(onSettled(task)).catch(() => undefined)
      const cancellation = cancelPromisesRef.current.get(task.id)
      if (cancellation) await cancellation
      cancelPromisesRef.current.delete(task.id)
      if (controllersRef.current.get(conversationId) === controller) controllersRef.current.delete(conversationId)
      update(conversationId, (run) =>
        run.active?.id === task.id ? { ...run, active: undefined, cancelling: false } : run,
      )
    }
  })

  // Start the next queued request of every idle conversation.
  useEffect(() => {
    if (!ready) return
    const idle = Object.entries(runs).filter(([, run]) => !run.active && run.queue.length > 0)
    if (idle.length === 0) return
    const timer = window.setTimeout(() => {
      for (const [conversationId] of idle) {
        const run = runsRef.current[conversationId]
        const next = run?.queue[0]
        if (!run || run.active || !next) continue
        update(conversationId, (current) => ({ ...current, queue: current.queue.slice(1), active: next }))
        void runTask(next)
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [ready, runTask, runs, update])

  // Leaving the screen stops every request still running.
  useEffect(() => {
    const controllers = controllersRef.current
    return () => {
      for (const [conversationId, controller] of controllers) {
        controller.abort()
        const task = runsRef.current[conversationId]?.active
        if (task) cancelRequestRef.current({ requestId: task.id, signal: AbortSignal.timeout(5000) })
      }
    }
  }, [])

  const enqueue = useCallback(
    (task: AgentTask, priority = false) =>
      update(task.conversationId, (run) => ({
        ...run,
        error: '',
        queue: priority ? [task, ...run.queue] : [...run.queue, task],
      })),
    [update],
  )

  const cancel = useCallback(
    (conversationId: string) => {
      const run = runsRef.current[conversationId]
      const task = run?.active
      if (!task || run.cancelling) return
      update(conversationId, (current) => ({ ...current, cancelling: true }))
      cancelPromisesRef.current.set(
        task.id,
        cancelRequestAsync({ requestId: task.id, signal: AbortSignal.timeout(5000) }).catch(() => undefined),
      )
      controllersRef.current.get(conversationId)?.abort()
    },
    [cancelRequestAsync, update],
  )

  const removeQueued = useCallback(
    (conversationId: string, taskId: string) =>
      update(conversationId, (run) => ({ ...run, queue: run.queue.filter((task) => task.id !== taskId) })),
    [update],
  )

  const markRead = useCallback(
    (conversationId: string) => {
      if (runsRef.current[conversationId]?.unread) update(conversationId, (run) => ({ ...run, unread: false }))
    },
    [update],
  )

  const markUnread = useCallback(
    (conversationId: string) => update(conversationId, (run) => ({ ...run, unread: true })),
    [update],
  )

  /** Forgets a deleted conversation, stopping its requests. */
  const drop = useCallback(
    (conversationId: string) => {
      cancel(conversationId)
      update(conversationId, (run) => ({ ...EMPTY_RUN, active: run.active, cancelling: run.cancelling }))
    },
    [cancel, update],
  )

  return { runs, enqueue, cancel, removeQueued, markRead, markUnread, drop }
}

export function conversationRun(runs: Record<string, ConversationRun>, conversationId: string | null) {
  return (conversationId && runs[conversationId]) || EMPTY_RUN
}

export function isRunBusy(run: ConversationRun | undefined) {
  return Boolean(run && (run.active || run.queue.length > 0))
}
