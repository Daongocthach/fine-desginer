import type { PopupTagMap } from '@/features/widgets/utils/popup-params.utils'
import { useMemo, useRef, useEffect, useState, type ReactNode } from 'react'
import type { EventHandler } from '@/features/event-handlers/types'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { TagWriter } from '@/features/widgets/types'
import type { ScriptHostBridge, ScriptHostController } from '../script-host/script-host'
import type { ScriptFetcher } from '../services/script-http-api.service'
import { ScreenLocalValuesContext, ScreenLocalValuesStore } from '../script-host/screen-local-values'
import { ScriptTextResolverContext, type ScriptTextResolver } from '../script-host/script-texts'
import { ScreenEventRunner } from './HandlerEventRunner'
import { ScriptHost } from './ScriptHost'

/** Server writers scripts use (`ctx.writeTag`, `ctx.getVar`, `ctx.setVar`); they reject with the server error. */
export interface ScriptWriters {
  writeTag: (tagId: string, value: unknown) => Promise<void>
  getVar: (name: string) => Promise<unknown>
  setVar: (name: string, value: unknown) => Promise<void>
  login?: (
    username: string,
    password: string,
  ) => Promise<{ username: string; displayName: string | null; role: string | null } | null>
}

const NO_HANDLERS: EventHandler[] = []

/**
 * Scripts of a running screen (preview and runtime): a host per screen for
 * widget actions and screen events. Work that runs once
 * when the project starts is the project's startup script, run by the server.
 */
export function ScriptRuntime({
  projectId,
  screen,
  handlers = NO_HANDLERS,
  writers,
  values,
  onNavigate,
  onOpenPopup,
  onClosePopup,
  onWriteTag,
  callApi,
  fetchHttp,
  showErrors = true,
  onScreenHost,
  resolveText,
  children,
}: {
  projectId?: string
  screen: { id: string; name: string }
  handlers?: readonly EventHandler[]
  writers: ScriptWriters | null
  values?: TagValueSnapshot
  onNavigate?: (screenId: string) => void
  onOpenPopup?: (id: string, tagMap?: PopupTagMap) => void
  onClosePopup?: () => void
  /** Tag writer of the page (WRITE_TAG actions of handlers). */
  onWriteTag?: TagWriter
  /** `ctx.api(name, vars?)` of the page: the designer or the runtime HTTP API endpoint. */
  callApi?: (name: string, vars?: Record<string, unknown>) => Promise<unknown>
  /** `ctx.fetch(url, options?)` of the page: the designer or the runtime HTTP fetch proxy. */
  fetchHttp?: ScriptFetcher
  showErrors?: boolean
  onScreenHost?: (host: ScriptHostController) => void
  /** Resolves Language table tokens (`{t.key}`) in texts set by scripts (`scriptTextResolver`). */
  resolveText?: ScriptTextResolver
  children: ReactNode
}) {
  const latest = useRef({ values, writers, onNavigate, onOpenPopup, onClosePopup })
  useEffect(() => {
    latest.current = { values, writers, onNavigate, onOpenPopup, onClosePopup }
  })
  const [tagListeners] = useState(() => new Set<() => void>())
  const localStore = useMemo(() => new ScreenLocalValuesStore(screen.id), [screen.id])
  const bridge = useMemo<ScriptHostBridge>(
    () => ({
      readTags: (tagIds) =>
        Object.fromEntries(tagIds.map((tagId) => [tagId, latest.current.values?.[tagId]?.value ?? null])),
      writeTag: (tagId, value) =>
        latest.current.writers ? latest.current.writers.writeTag(tagId, value) : Promise.reject(new Error('—')),
      getVar: (name) => (latest.current.writers ? latest.current.writers.getVar(name) : Promise.resolve(null)),
      setVar: (name, value) =>
        latest.current.writers ? latest.current.writers.setVar(name, value) : Promise.reject(new Error('—')),
      login: (username, password) =>
        latest.current.writers?.login ? latest.current.writers.login(username, password) : Promise.resolve(null),
      getWidgetValue: (target) => localStore.getValue(target),
      setWidgetValue: (target, value) => localStore.setValue(target, value),
      navigate: (screenId) => latest.current.onNavigate?.(screenId),
      openPopup: (id) => latest.current.onOpenPopup?.(id),
      closePopup: () => latest.current.onClosePopup?.(),
      subscribeTags: (listener) => {
        tagListeners.add(listener)
        return () => tagListeners.delete(listener)
      },
    }),
    [localStore, tagListeners],
  )
  // Long-running scripts (ctx.onTagChange) get new values; runs after `latest` holds them.
  useEffect(() => {
    tagListeners.forEach((listener) => listener())
  }, [tagListeners, values])
  const screenHandlers = useMemo(
    () => handlers.filter((handler) => handler.screenId === screen.id),
    [handlers, screen.id],
  )
  const callbacks = { values, onNavigate, onOpenPopup, onClosePopup, onWriteTag }
  return (
    <ScriptHost
      key={screen.id}
      projectId={projectId}
      screen={screen}
      bridge={bridge}
      callApi={callApi}
      fetchHttp={fetchHttp}
      showErrors={showErrors}
      onReady={onScreenHost}
    >
      <ScreenLocalValuesContext.Provider value={localStore}>
        {screenHandlers.length > 0 && (
          <ScreenEventRunner
            key={screen.id}
            projectId={projectId}
            handlers={screenHandlers}
            screenName={screen.name}
            {...callbacks}
          />
        )}
        {resolveText ? (
          <ScriptTextResolverContext.Provider value={resolveText}>{children}</ScriptTextResolverContext.Provider>
        ) : (
          children
        )}
      </ScreenLocalValuesContext.Provider>
    </ScriptHost>
  )
}
