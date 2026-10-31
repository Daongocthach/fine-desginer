import type { PopupTagMap } from '@/features/widgets/utils/popup-params.utils'
import { useMemo, useRef, useEffect, useState, type ReactNode } from 'react'
import type { EventHandler } from '@/features/event-handlers/types'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { TagWriter } from '@/features/widgets/types'
import type { ScriptHostBridge, ScriptHostController } from '../script-host/script-host'
import { ProjectEventRunner, ScreenEventRunner } from './HandlerEventRunner'
import { ScriptHost } from './ScriptHost'

/** Server writers scripts use (`ctx.writeTag`, `ctx.getVar`, `ctx.setVar`); they reject with the server error. */
export interface ScriptWriters {
  writeTag: (tagId: string, value: unknown) => Promise<void>
  getVar: (name: string) => Promise<unknown>
  setVar: (name: string, value: unknown) => Promise<void>
}

const NO_HANDLERS: EventHandler[] = []

/**
 * Scripts of a running screen (preview and runtime): a project-level host for
 * RUNTIME_START / TAG_CHANGE that lives for the whole session, and a host per
 * screen for widget actions, SCREEN_OPEN / SCREEN_CLOSE and TIMER.
 */
export function ScriptRuntime({
  projectId,
  projectName,
  screen,
  handlers = NO_HANDLERS,
  writers,
  values,
  onNavigate,
  onOpenPopup,
  onClosePopup,
  onWriteTag,
  showErrors = true,
  onProjectHost,
  onScreenHost,
  children,
}: {
  projectId?: string
  projectName: string
  screen: { id: string; name: string }
  handlers?: readonly EventHandler[]
  writers: ScriptWriters | null
  values?: TagValueSnapshot
  onNavigate?: (screenId: string) => void
  onOpenPopup?: (id: string, tagMap?: PopupTagMap) => void
  onClosePopup?: () => void
  /** Tag writer of the page (WRITE_TAG actions of handlers). */
  onWriteTag?: TagWriter
  showErrors?: boolean
  onProjectHost?: (host: ScriptHostController) => void
  onScreenHost?: (host: ScriptHostController) => void
  children: ReactNode
}) {
  const latest = useRef({ values, writers, onNavigate, onOpenPopup, onClosePopup })
  useEffect(() => {
    latest.current = { values, writers, onNavigate, onOpenPopup, onClosePopup }
  })
  const [tagListeners] = useState(() => new Set<() => void>())
  const bridge = useMemo<ScriptHostBridge>(
    () => ({
      readTags: (tagIds) =>
        Object.fromEntries(tagIds.map((tagId) => [tagId, latest.current.values?.[tagId]?.value ?? null])),
      writeTag: (tagId, value) =>
        latest.current.writers ? latest.current.writers.writeTag(tagId, value) : Promise.reject(new Error('—')),
      getVar: (name) => (latest.current.writers ? latest.current.writers.getVar(name) : Promise.resolve(null)),
      setVar: (name, value) =>
        latest.current.writers ? latest.current.writers.setVar(name, value) : Promise.reject(new Error('—')),
      navigate: (screenId) => latest.current.onNavigate?.(screenId),
      openPopup: (id) => latest.current.onOpenPopup?.(id),
      closePopup: () => latest.current.onClosePopup?.(),
      subscribeTags: (listener) => {
        tagListeners.add(listener)
        return () => tagListeners.delete(listener)
      },
    }),
    [tagListeners],
  )
  // Long-running scripts (ctx.onTagChange) get new values; runs after `latest` holds them.
  useEffect(() => {
    tagListeners.forEach((listener) => listener())
  }, [tagListeners, values])
  const screenHandlers = useMemo(
    () => handlers.filter((handler) => handler.screenId === screen.id),
    [handlers, screen.id],
  )
  const projectHandlers = useMemo(() => handlers.filter((handler) => !handler.screenId), [handlers])
  const callbacks = { values, onNavigate, onOpenPopup, onClosePopup, onWriteTag }
  return (
    <ScriptHost
      projectId={projectId}
      screen={{ id: `project:${projectId ?? ''}`, name: projectName }}
      bridge={bridge}
      showErrors={showErrors}
      onReady={onProjectHost}
    >
      {projectHandlers.length > 0 && (
        <ProjectEventRunner handlers={projectHandlers} projectName={projectName} {...callbacks} />
      )}
      <ScriptHost
        key={screen.id}
        projectId={projectId}
        screen={screen}
        bridge={bridge}
        showErrors={showErrors}
        onReady={onScreenHost}
      >
        {screenHandlers.length > 0 && (
          <ScreenEventRunner key={screen.id} handlers={screenHandlers} screenName={screen.name} {...callbacks} />
        )}
        {children}
      </ScriptHost>
    </ScriptHost>
  )
}
