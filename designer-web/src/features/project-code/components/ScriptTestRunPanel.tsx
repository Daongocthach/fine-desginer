import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Play } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Spinner } from '@/common/components/ui/spinner'
import { Textarea } from '@/common/components/ui/textarea'
import { SCREEN_EVENTS, WIDGET_EVENTS } from '@/features/widgets/utils/event-actions.utils'
import { callProjectHttpApi, fetchProjectHttp } from '../services'
import { ScriptHostController, type ScriptAsset } from '../script-host/script-host'
import { parseScriptExports } from '../utils/script-exports'
import { ScriptConsolePanel } from './ScriptConsolePanel'

const TEST_EVENTS = [...new Set([...WIDGET_EVENTS, ...SCREEN_EVENTS])]

function parseJsonObject(text: string): Record<string, unknown> | undefined {
  if (!text.trim()) return {}
  try {
    const value: unknown = JSON.parse(text)
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined
  } catch {
    return undefined
  }
}

/**
 * "Test run" of the script being edited: runs a chosen function with a fake
 * event and JSON values/args in a mock script host. Tag writes, variables and
 * navigation are not executed, only recorded in the console; `fetch` and
 * `ctx.api` run for real under the frame's CSP.
 */
export function ScriptTestRunPanel({
  projectId,
  asset,
  scripts,
}: {
  /** Project whose HTTP APIs `ctx.api` calls (for real, as in the designer). */
  projectId: string
  /** The edited script, with its unsaved name and source. */
  asset: ScriptAsset
  /** Other scripts of the project (imports). */
  scripts: readonly ScriptAsset[]
}) {
  const { t } = useTranslation()
  const functions = useMemo(() => parseScriptExports(asset.source).functions, [asset.source])
  const [fn, setFn] = useState<string>()
  const [event, setEvent] = useState<string>('CLICK')
  const [valuesText, setValuesText] = useState('{}')
  const [argsText, setArgsText] = useState('{}')
  const [running, setRunning] = useState(false)
  const assetsRef = useRef<readonly ScriptAsset[]>([])
  const projectIdRef = useRef(projectId)
  const lastSource = useRef<string | undefined>(undefined)
  useEffect(() => {
    assetsRef.current = [asset, ...scripts.filter((script) => script.id !== asset.id)]
    projectIdRef.current = projectId
  })
  const [host] = useState(
    () =>
      new ScriptHostController({
        mode: 'mock',
        screen: { id: 'test-run', name: t('scripts.testRun.screenName') },
        getAssets: () => assetsRef.current,
        getBridge: () => null,
        callApi: (name, vars) => callProjectHttpApi(projectIdRef.current, name, vars),
        fetchHttp: (url, options) => fetchProjectHttp(projectIdRef.current, url, options),
        messages: {
          timeout: (seconds) => t('scripts.host.timeout', { seconds }),
          reset: t('scripts.host.reset'),
          scriptNotFound: t('scripts.host.scriptNotFound'),
          writeNotAllowed: (tagId) => t('scripts.host.writeNotAllowed', { tagId }),
          unavailable: t('scripts.host.unavailable'),
          loginOnlyInRuntime: t('scripts.host.loginOnlyInRuntime'),
        },
      }),
  )
  useEffect(() => {
    host.retain()
    return () => host.release()
  }, [host])
  const selected = fn && functions.some((item) => item.name === fn) ? fn : functions[0]?.name
  const values = parseJsonObject(valuesText)
  const args = parseJsonObject(argsText)
  const analysis = useMemo(() => parseScriptExports(asset.source), [asset.source])

  async function run() {
    if (!selected || !values || !args) return
    // An edited source is a new module: start from a fresh frame.
    if (lastSource.current !== undefined && lastSource.current !== asset.source) host.restart()
    lastSource.current = asset.source
    setRunning(true)
    try {
      await host.run({
        assetId: asset.id,
        fn: selected,
        args,
        values,
        event: { type: event },
        widget: { id: 'test-widget', name: t('scripts.testRun.widgetName') },
        source: t('scripts.testRun.source'),
      })
    } catch {
      /* Shown in the console. */
    } finally {
      setRunning(false)
    }
  }

  return (
    <section
      aria-label={t('scripts.testRun.title')}
      className="flex min-h-0 flex-col border-t border-border bg-muted/30"
    >
      <div className="flex flex-wrap items-end gap-2 px-3 py-2">
        <Select value={selected} onValueChange={setFn} disabled={!functions.length}>
          <SelectTrigger label={t('scripts.testRun.function')} className="h-8 w-48 font-mono text-xs">
            <SelectValue placeholder={t('scripts.testRun.noFunction')} />
          </SelectTrigger>
          <SelectContent className="text-xs">
            {functions.map((item) => (
              <SelectItem key={item.name} value={item.name}>
                <span className="font-mono">{item.name}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={event} onValueChange={setEvent}>
          <SelectTrigger label={t('scripts.testRun.event')} className="h-8 w-44 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="text-xs">
            {TEST_EVENTS.map((item) => (
              <SelectItem key={item} value={item}>
                {t(`scripts.events.${item}`, item)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Textarea
          label={t('scripts.testRun.values')}
          value={valuesText}
          onChange={(change) => setValuesText(change.target.value)}
          error={values ? undefined : t('scripts.testRun.invalidJson')}
          rows={1}
          className="min-h-8 w-56 font-mono text-xs"
        />
        <Textarea
          label={t('scripts.testRun.args')}
          value={argsText}
          onChange={(change) => setArgsText(change.target.value)}
          error={args ? undefined : t('scripts.testRun.invalidJson')}
          rows={1}
          className="min-h-8 w-56 font-mono text-xs"
        />
        <Button
          type="button"
          size="sm"
          className="gap-1.5"
          disabled={running || !selected || !values || !args || Boolean(analysis.syntaxError)}
          onClick={() => void run()}
        >
          {running ? <Spinner size={14} className="size-3.5" /> : <Play size={14} />}
          {t('scripts.testRun.run')}
        </Button>
        <p className="basis-full text-2xs text-muted-foreground">{t('scripts.testRun.hint')}</p>
      </div>
      <ScriptConsolePanel hosts={[host]} className="h-48" />
    </section>
  )
}
