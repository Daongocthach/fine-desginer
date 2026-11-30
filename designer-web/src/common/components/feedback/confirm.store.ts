import { create } from 'zustand'

export interface ConfirmOptions {
  /** Main question shown to the user. */
  message: string
  /** Dialog title; defaults to the generic "Confirm" label. */
  title?: string
  confirmLabel?: string
  cancelLabel?: string
  /** Styles the confirm button as a destructive action (delete, discard...). */
  destructive?: boolean
  /** Error alert: one "OK" button, no cancel (see `alertError`). */
  alert?: boolean
}

interface PendingConfirm extends ConfirmOptions {
  id: number
  resolve: (confirmed: boolean) => void
}

interface ConfirmState {
  queue: PendingConfirm[]
  push: (request: PendingConfirm) => void
  settle: (id: number, confirmed: boolean) => void
}

export const useConfirmStore = create<ConfirmState>((set, get) => ({
  queue: [],
  push: (request) => set((state) => ({ queue: [...state.queue, request] })),
  settle: (id, confirmed) => {
    const request = get().queue.find((item) => item.id === id)
    if (!request) return
    set((state) => ({ queue: state.queue.filter((item) => item.id !== id) }))
    request.resolve(confirmed)
  },
}))

let nextId = 0

/**
 * Shows an error in an app-styled alert dialog with a single OK button; resolves when it is closed.
 * The same message already waiting in the queue is not shown twice.
 */
export function alertError(message: string, title?: string): Promise<void> {
  const { queue } = useConfirmStore.getState()
  if (queue.some((item) => item.alert && item.message === message && item.title === title)) return Promise.resolve()
  return new Promise((resolve) => {
    nextId += 1
    useConfirmStore.getState().push({ message, title, alert: true, id: nextId, resolve: () => resolve() })
  })
}

/**
 * App-styled replacement for `window.confirm`. Resolves true when the user confirms.
 * Requires `<ConfirmDialogHost />` to be mounted once (see `App.tsx`).
 */
export function confirmDialog(options: ConfirmOptions | string): Promise<boolean> {
  const normalized = typeof options === 'string' ? { message: options } : options
  return new Promise((resolve) => {
    nextId += 1
    useConfirmStore.getState().push({ ...normalized, id: nextId, resolve })
  })
}
