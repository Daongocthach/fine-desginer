import { createContext, useContext, useEffect, useSyncExternalStore } from 'react'

export interface RegisteredWidget {
  id: string
  name?: string | null
  defaultValue?: unknown
}

/**
 * Client-local value and draft store for widgets on the active screen.
 * Discarded when the screen closes or navigates.
 */
export class ScreenLocalValuesStore {
  private values = new Map<string, unknown>()
  private drafts = new Map<string, string | null>()
  private widgets = new Map<string, RegisteredWidget>()
  private versions = new Map<string, number>()
  private listeners = new Set<() => void>()

  constructor(readonly screenId?: string) {}

  register(widget: RegisteredWidget): () => void {
    this.widgets.set(widget.id, widget)
    return () => {
      this.widgets.delete(widget.id)
      this.drafts.delete(widget.id)
    }
  }

  /**
   * Reads current value of a widget by id or name: returns active in-progress draft
   * if user is typing, or committed local value, or initial default value.
   */
  getValue(target: string): unknown {
    const id = this.resolveId(target)
    if (!id) return ''
    if (this.drafts.has(id)) {
      const draft = this.drafts.get(id)
      if (draft !== null && draft !== undefined) return draft
    }
    if (this.values.has(id)) {
      return this.values.get(id) ?? ''
    }
    const registered = this.widgets.get(id)
    return registered?.defaultValue !== undefined && registered.defaultValue !== null ? registered.defaultValue : ''
  }

  getLocalValue(id: string): unknown {
    return this.values.get(id)
  }

  getVersion(id: string): number {
    return this.versions.get(id) ?? 0
  }

  setDraft(id: string, draft: string | null): void {
    if (draft === null) {
      this.drafts.delete(id)
    } else {
      this.drafts.set(id, draft)
    }
  }

  setValue(target: string, value: unknown): void {
    const id = this.resolveId(target)
    if (!id) return
    this.drafts.delete(id)
    this.values.set(id, value)
    this.versions.set(id, (this.versions.get(id) ?? 0) + 1)
    this.notify()
  }

  resolveId(target: string): string | undefined {
    if (!target) return undefined
    if (this.widgets.has(target)) return target
    for (const [id, w] of this.widgets) {
      if (w.name === target) return id
    }
    return target
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private notify(): void {
    this.listeners.forEach((listener) => listener())
  }
}

export const ScreenLocalValuesContext = createContext<ScreenLocalValuesStore | null>(null)

export function useScreenLocalValues(): ScreenLocalValuesStore | null {
  return useContext(ScreenLocalValuesContext)
}

const NOOP_SUBSCRIBE = () => () => undefined

export function useWidgetLocalValue(
  widget: { id: string; name?: string | null },
  fallbackValue?: unknown,
): {
  localValue: unknown
  setLocalValue: (next: unknown) => void
  setDraftValue: (draft: string | null) => void
  version: number
} {
  const store = useScreenLocalValues()
  const widgetId = widget.id
  const widgetName = widget.name

  useEffect(() => {
    if (!store) return
    return store.register({ id: widgetId, name: widgetName, defaultValue: fallbackValue })
  }, [fallbackValue, store, widgetId, widgetName])

  const localValue = useSyncExternalStore(
    store ? store.subscribe : NOOP_SUBSCRIBE,
    () => (store ? store.getLocalValue(widgetId) : undefined),
    () => undefined,
  )

  const version = useSyncExternalStore(
    store ? store.subscribe : NOOP_SUBSCRIBE,
    () => (store ? store.getVersion(widgetId) : 0),
    () => 0,
  )

  const setLocalValue = (next: unknown) => {
    store?.setValue(widgetId, next)
  }

  const setDraftValue = (draft: string | null) => {
    store?.setDraft(widgetId, draft)
  }

  return { localValue, setLocalValue, setDraftValue, version }
}
