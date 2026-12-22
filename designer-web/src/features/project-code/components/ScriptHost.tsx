import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { useProjectCode } from '../hooks/useProjectCode'
import { ScriptHostController, type ScriptAsset, type ScriptHostBridge } from '../script-host/script-host'
import type { ScriptFetcher } from '../services/script-http-api.service'
import { ScriptHostContext } from '../script-host/script-host.context'
import { HtmlApiContext, HtmlFetchContext } from '../script-host/html-api.context'

/** Grace period for runs started while the screen closes (SCREEN_CLOSE handlers). */
const CLOSE_GRACE_MS = 3000

/**
 * One script frame for the screen it wraps (`key` it by screen id). Widgets,
 * screen and project handlers below run their RUN_SCRIPT actions through it.
 * The frame is created on the first run only.
 */
export function ScriptHost({
  projectId,
  screen,
  bridge,
  callApi,
  fetchHttp,
  assets,
  mode = 'live',
  showErrors = true,
  onReady,
  children,
}: {
  projectId?: string
  screen: { id: string; name: string }
  bridge: ScriptHostBridge | null
  /** `ctx.api(name, vars?)`: the HTTP API call of the page (designer or runtime endpoint); absent = unavailable. */
  callApi?: (name: string, vars?: Record<string, unknown>) => Promise<unknown>
  /** `ctx.fetch(url, options?)`: proxies an ad-hoc HTTP request through the server; absent = unavailable. */
  fetchHttp?: ScriptFetcher
  /** Code assets to run; defaults to the project's (the published ones inside runtime). */
  assets?: readonly ScriptAsset[]
  mode?: 'live' | 'mock'
  /** Show run errors as short toasts (runtime has no console). */
  showErrors?: boolean
  onReady?: (host: ScriptHostController) => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  const query = useProjectCode(assets ? undefined : projectId)
  const assetsRef = useRef<readonly ScriptAsset[]>([])
  const bridgeRef = useRef(bridge)
  const callApiRef = useRef(callApi)
  const fetchHttpRef = useRef(fetchHttp)
  const showErrorsRef = useRef(showErrors)
  // Children wait for the code list, so SCREEN_OPEN never runs before its scripts are known.
  const ready = assets !== undefined || query.data !== undefined || query.isError || !projectId
  // Layout effect: runs before the children's passive effects (SCREEN_OPEN), so they see the list.
  useLayoutEffect(() => {
    assetsRef.current = assets ?? query.data ?? []
  })
  useEffect(() => {
    bridgeRef.current = bridge
    callApiRef.current = callApi
    fetchHttpRef.current = fetchHttp
    showErrorsRef.current = showErrors
  })
  const [host] = useState(
    () =>
      new ScriptHostController({
        mode,
        screen,
        getAssets: () => assetsRef.current,
        getBridge: () => bridgeRef.current,
        callApi: callApi
          ? (name, vars) =>
              callApiRef.current
                ? callApiRef.current(name, vars)
                : Promise.reject(new Error(t('scripts.host.unavailable')))
          : undefined,
        fetchHttp: fetchHttp
          ? (url, options) =>
              fetchHttpRef.current
                ? fetchHttpRef.current(url, options)
                : Promise.reject(new Error(t('scripts.host.unavailable')))
          : undefined,
        messages: {
          timeout: (seconds) => t('scripts.host.timeout', { seconds }),
          reset: t('scripts.host.reset'),
          scriptNotFound: t('scripts.host.scriptNotFound'),
          writeNotAllowed: (tagId) => t('scripts.host.writeNotAllowed', { tagId }),
          unavailable: t('scripts.host.unavailable'),
          loginOnlyInRuntime: t('scripts.host.loginOnlyInRuntime'),
        },
        onError: (message, request) => {
          const source = request.source ?? request.fn
          console.error(`[FineDesign Script] ${source}: ${message}`)
          if (showErrorsRef.current)
            toast.error(t('scripts.host.errorToast', { source, message }), {
              id: `script-error:${source}`,
            })
        },
      }),
  )
  // `fine.api` of HTML widgets: the same caller as `ctx.api`, stable across renders.
  const htmlApi = useCallback(
    (name: string, vars?: Record<string, unknown>) =>
      callApiRef.current ? callApiRef.current(name, vars) : Promise.reject(new Error(t('scripts.host.unavailable'))),
    [t],
  )
  // `fine.fetch` of HTML widgets: the same proxy as `ctx.fetch`, stable across renders.
  const htmlFetch = useCallback<ScriptFetcher>(
    (url, options) =>
      fetchHttpRef.current ? fetchHttpRef.current(url, options) : Promise.reject(new Error(t('scripts.host.unavailable'))),
    [t],
  )
  useEffect(() => {
    onReady?.(host)
  }, [host, onReady])
  useEffect(() => {
    host.retain()
    return () => host.release(CLOSE_GRACE_MS)
  }, [host])
  if (!ready) return null
  return (
    <ScriptHostContext.Provider value={host}>
      <HtmlApiContext.Provider value={callApi ? htmlApi : undefined}>
        <HtmlFetchContext.Provider value={fetchHttp ? htmlFetch : undefined}>{children}</HtmlFetchContext.Provider>
      </HtmlApiContext.Provider>
    </ScriptHostContext.Provider>
  )
}
