import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/providers/auth/authStore'
import { useStableCallback } from '@/hooks/useStableCallback'
import type { AgentChatInput, AgentChatMode, AgentChatResponse } from '../types'
import { useAgentChat, useCancelAgentChat } from './useDesignerAgent'

/** A request waiting or running in one conversation. Its id is also the stored message id. */
export interface AgentTask {
  id: string
  conversationId: string
  /** Screen the request was sent from: it designs this screen, even after the user moves on. */
  screenId: string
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

interface ProjectRuns {
  runs: Record<string, ConversationRun>
  controllers: Map<string, AbortController>
  cancellations: Map<string, Promise<unknown>>
  acceptance: Map<string, Promise<void>>
  submitted: Map<string, Promise<{ result: AgentChatResponse } | { error: unknown }>>
  listeners: Set<() => void>
}

// Requests belong to a project and login session, rather than its mounted panel:
// they keep running while the user moves between the screens of the project.
const sessions = new WeakMap<QueryClient, Map<string, ProjectRuns>>()
function projectRuns(client: QueryClient, key: string): ProjectRuns {
  let projects = sessions.get(client)
  if (!projects) sessions.set(client, (projects = new Map()))
  let session = projects.get(key)
  if (!session) {
    session = {
      runs: {},
      controllers: new Map(),
      cancellations: new Map(),
      submitted: new Map(),
      acceptance: new Map(),
      listeners: new Set(),
    }
    projects.set(key, session)
  }
  return session
}

function isAbortError(error: unknown) {
  return error instanceof DOMException
    ? error.name === 'AbortError'
    : error instanceof Error && error.name === 'AbortError'
}

interface UseAgentConversationRunsOptions {
  /** Open screen: cancellations are sent from it. */
  screenId: string
  projectId: string
  /** Queued requests start only while this is true (editable, saved, not applying). */
  ready: boolean
  /** Captures the draft, images and settings when a request is enqueued. */
  buildInput: (task: AgentTask, signal: AbortSignal) => Promise<AgentChatInput>
  /** Called after the server answered, before the task stops showing as running. */
  onResult: (task: AgentTask, result: AgentChatResponse) => Promise<void> | void
  /** Called once a task ended in any way, before it stops showing as running (refresh stored messages). */
  onSettled: (task: AgentTask) => Promise<void> | void
  fallbackError: string
}

export function useAgentConversationRuns({
  screenId,
  projectId,
  ready,
  buildInput,
  onResult,
  onSettled,
  fallbackError,
}: UseAgentConversationRunsOptions) {
  const chat = useAgentChat()
  const { mutateAsync: cancelRequestAsync } = useCancelAgentChat(screenId)
  const queryClient = useQueryClient()
  const version = useAuthStore((state) => state.sessionVersion)
  const session = projectRuns(queryClient, `${version}:${projectId}`)
  const mounted = useRef(false)
  const subscribe = useCallback(
    (listener: () => void) => {
      session.listeners.add(listener)
      return () => {
        session.listeners.delete(listener)
      }
    },
    [session],
  )
  const runs = useSyncExternalStore(subscribe, () => session.runs)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const update = useCallback(
    (conversationId: string, change: (run: ConversationRun) => ConversationRun) => {
      session.runs = { ...session.runs, [conversationId]: change(session.runs[conversationId] ?? EMPTY_RUN) }
      session.listeners.forEach((listener) => listener())
    },
    [session],
  )

  // Send queued work immediately so the server owns its execution even if
  // this tab is closed. The local queue controls presentation of the replies.
  const prepare = useStableCallback((task: AgentTask, priority: boolean = false) => {
    const controller = new AbortController()
    session.controllers.set(task.id, controller)
    // Capture immediately, but submit in order even if an image takes longer
    // to encode. Wait for acknowledgement, not for the previous model reply.
    const inputPromise = buildInput(task, controller.signal).then(
      (input) => ({ input }),
      (error: unknown) => ({ error }),
    )
    const previous = session.acceptance.get(task.conversationId)
    let accepted!: () => void
    const acceptance = new Promise<void>((resolve) => {
      accepted = resolve
    })
    session.acceptance.set(task.conversationId, acceptance)
    const submitted = (async () => {
      await previous
      try {
        const prepared = await inputPromise
        if ('error' in prepared) throw prepared.error
        controller.signal.throwIfAborted()
        if (!useAuthStore.getState().isCurrentVersion(version)) throw new DOMException('Session changed', 'AbortError')
        update(task.conversationId, (run) => (run.active?.id === task.id ? { ...run, phase: 'responding' } : run))
        return await chat.mutateAsync({
          screenId: task.screenId,
          input: { ...prepared.input, priority: priority || undefined },
          signal: controller.signal,
          onAccepted: accepted,
        })
      } finally {
        accepted()
        if (session.acceptance.get(task.conversationId) === acceptance) session.acceptance.delete(task.conversationId)
      }
    })().then(
      (result) => ({ result }),
      (error: unknown) => ({ error }),
    )
    session.submitted.set(task.id, submitted)
  })

  const runTask = useStableCallback(async (task: AgentTask) => {
    const { conversationId } = task
    if (!session.submitted.has(task.id)) prepare(task)
    const controller = session.controllers.get(task.id)!
    update(conversationId, (run) => ({ ...run, active: task, phase: 'responding', cancelling: false, error: '' }))
    try {
      const outcome = await session.submitted.get(task.id)!
      if ('error' in outcome) throw outcome.error
      const result = outcome.result
      controller.signal.throwIfAborted()
      // Detached panels must not apply proposals to an obsolete canvas.
      // Replies remain stored on the server for review when returning.
      if (mounted.current && useAuthStore.getState().isCurrentVersion(version)) await onResult(task, result)
      else update(conversationId, (run) => ({ ...run, unread: true }))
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
      const cancellation = session.cancellations.get(task.id)
      if (cancellation) await cancellation
      session.cancellations.delete(task.id)
      session.controllers.delete(task.id)
      session.submitted.delete(task.id)
      update(conversationId, (run) =>
        run.active?.id === task.id ? { ...run, active: undefined, cancelling: false } : run,
      )
      // No mounted effect is available to advance a background queue.
      const next = session.runs[conversationId]?.queue[0]
      if (session.listeners.size === 0 && next && useAuthStore.getState().sessionVersion === version) {
        update(conversationId, (run) => ({ ...run, queue: run.queue.slice(1), active: next }))
        void runTask(next)
      }
    }
  })

  // Start the next queued request of every idle conversation.
  useEffect(() => {
    if (!ready) return
    const idle = Object.entries(runs).filter(([, run]) => !run.active && run.queue.length > 0)
    if (idle.length === 0) return
    const timer = window.setTimeout(() => {
      for (const [conversationId] of idle) {
        const run = session.runs[conversationId]
        const next = run?.queue[0]
        if (!run || run.active || !next) continue
        update(conversationId, (current) => ({ ...current, queue: current.queue.slice(1), active: next }))
        void runTask(next)
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [ready, runTask, runs, update, session])

  const enqueue = useStableCallback((task: AgentTask, priority: boolean = false) => {
    if (!ready) return
    update(task.conversationId, (run) => ({
      ...run,
      error: '',
      queue: priority ? [task, ...run.queue] : [...run.queue, task],
    }))
    prepare(task, priority)
  })

  const cancel = useCallback(
    (conversationId: string) => {
      const run = session.runs[conversationId]
      const task = run?.active
      if (!task || run.cancelling) return
      update(conversationId, (current) => ({ ...current, cancelling: true }))
      session.cancellations.set(
        task.id,
        cancelRequestAsync({ requestId: task.id, signal: AbortSignal.timeout(5000) }).catch(() => undefined),
      )
      session.controllers.get(task.id)?.abort()
    },
    [cancelRequestAsync, update, session],
  )

  const removeQueued = useCallback(
    (conversationId: string, taskId: string) => {
      session.controllers.get(taskId)?.abort()
      session.controllers.delete(taskId)
      session.submitted.delete(taskId)
      void cancelRequestAsync({ requestId: taskId, signal: AbortSignal.timeout(5000) }).catch(() => undefined)
      update(conversationId, (run) => ({ ...run, queue: run.queue.filter((task) => task.id !== taskId) }))
    },
    [session, cancelRequestAsync, update],
  )

  const markRead = useCallback(
    (conversationId: string) => {
      if (session.runs[conversationId]?.unread) update(conversationId, (run) => ({ ...run, unread: false }))
    },
    [update, session],
  )

  const markUnread = useCallback(
    (conversationId: string) => update(conversationId, (run) => ({ ...run, unread: true })),
    [update],
  )

  /** Forgets a deleted conversation, stopping its requests. */
  const drop = useCallback(
    (conversationId: string) => {
      cancel(conversationId)
      for (const task of session.runs[conversationId]?.queue ?? []) removeQueued(conversationId, task.id)
      update(conversationId, (run) => ({ ...EMPTY_RUN, active: run.active, cancelling: run.cancelling }))
    },
    [cancel, update, removeQueued, session],
  )

  return { runs, enqueue, cancel, removeQueued, markRead, markUnread, drop }
}

export function conversationRun(runs: Record<string, ConversationRun>, conversationId: string | null) {
  return (conversationId && runs[conversationId]) || EMPTY_RUN
}

export function isRunBusy(run: ConversationRun | undefined) {
  return Boolean(run && (run.active || run.queue.length > 0))
}
