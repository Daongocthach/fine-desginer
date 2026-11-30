import { useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useScreen } from '@/features/screens/hooks/useScreens'
import { EmbeddedScreenContext, useEmbeddedScreen, type EmbeddedScreenInfo } from '../hooks/useEmbeddedScreen'
import { useScreenWidgets } from '../hooks/useScreenWidgets'
import { useProjectDesign } from '../hooks/useProjectDesign'
import { projectThemeVars } from '../utils/hmi-theme.utils'
import { embeddedScreenInfoOf } from '../utils/embedded-screen.utils'
import { remapTagIds } from '../utils/popup-params.utils'
import {
  fitScreen,
  MAX_SCREEN_CONTAINER_DEPTH,
  screenContainerConfigOf,
  selectScreenContainerPage,
} from '../utils/screen-container.utils'
import type { DesignerWidget, WidgetComponentProps } from '../types'
import { WidgetRenderer } from './WidgetRenderer'

const NO_WIDGETS: DesignerWidget[] = []

function ContainerNotice({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="grid h-full w-full place-items-center p-2 text-center text-xs text-muted-foreground">
      {children}
    </div>
  )
}

/**
 * Designer and thumbnails without a runtime canvas: the shown screen, read-only,
 * drawn with the plain widget renderers. Nested containers stay on the path.
 */
function EmbeddedScreenSample({
  screenId,
  widgets,
  projectId,
  path,
}: {
  screenId: string
  widgets: DesignerWidget[]
  projectId?: string
  path: readonly string[]
}) {
  const value = useMemo(() => ({ path: [...path, screenId] }), [path, screenId])
  return (
    <EmbeddedScreenContext.Provider value={value}>
      {widgets.map((item) => (
        <div
          key={item.id}
          className="absolute"
          style={{ left: item.x, top: item.y, width: item.width, height: item.height, zIndex: item.zIndex }}
        >
          <WidgetRenderer widget={item} projectId={projectId} />
        </div>
      ))}
    </EmbeddedScreenContext.Provider>
  )
}

export function ScreenContainerWidget({ widget, values, projectId, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const embedded = useEmbeddedScreen()
  const projectTheme = useProjectDesign().hmiTheme
  const config = useMemo(() => screenContainerConfigOf(widget.config), [widget.config])
  const target = selectScreenContainerPage(config, values?.page)
  const screenId = target?.screenId
  const tagMap = target?.tagMap
  // Without a surrounding canvas the container's own screen starts the path.
  const path: readonly string[] = embedded.path.length ? embedded.path : widget.screenId ? [widget.screenId] : []

  // Data comes from the surrounding view when it has it; otherwise from the designer API.
  const widgetsQuery = useScreenWidgets(embedded.getScreenWidgets || !screenId ? undefined : screenId)
  const screenQuery = useScreen(embedded.getScreenInfo || !screenId ? undefined : screenId)
  const sourceWidgets = screenId ? (embedded.getScreenWidgets?.(screenId) ?? widgetsQuery.data) : undefined
  const info: EmbeddedScreenInfo | undefined = screenId
    ? (embedded.getScreenInfo?.(screenId) ?? (screenQuery.data ? embeddedScreenInfoOf(screenQuery.data) : undefined))
    : undefined
  const shown = useMemo(() => remapTagIds(sourceWidgets ?? NO_WIDGETS, tagMap), [sourceWidgets, tagMap])

  if (!target || !screenId) {
    if (runtime) return null
    return (
      <ContainerNotice>
        {t(config.pages.length ? 'widgets.screenContainer.noMatch' : 'widgets.screenContainer.noPages')}
      </ContainerNotice>
    )
  }
  if (path.includes(screenId)) return <ContainerNotice>{t('widgets.screenContainer.cycle')}</ContainerNotice>
  if (path.length > MAX_SCREEN_CONTAINER_DEPTH)
    return <ContainerNotice>{t('widgets.screenContainer.tooDeep')}</ContainerNotice>
  if (!info) {
    // Only the designer queries are in use; a disabled query reports pending too.
    const loading =
      (!embedded.getScreenInfo && screenQuery.isPending) || (!embedded.getScreenWidgets && widgetsQuery.isPending)
    return loading ? null : <ContainerNotice>{t('widgets.screenContainer.missing')}</ContainerNotice>
  }

  const { scale, offset } = fitScreen(config.fit, { width: widget.width, height: widget.height }, info)
  const content = embedded.renderScreen
    ? embedded.renderScreen({ screenId, widgets: shown, width: info.width, height: info.height, key: screenId })
    : sourceWidgets && <EmbeddedScreenSample screenId={screenId} widgets={shown} projectId={projectId} path={path} />

  return (
    <div className="relative h-full w-full overflow-hidden" data-screen-container={screenId}>
      <div
        data-hmi-theme={info.theme}
        className="absolute left-0 top-0 overflow-hidden"
        style={{
          ...projectThemeVars(projectTheme, info.theme ?? 'light'),
          width: info.width,
          height: info.height,
          background: info.background,
          transformOrigin: 'top left',
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale.x}, ${scale.y})`,
          pointerEvents: runtime ? undefined : 'none',
        }}
      >
        {content}
      </div>
    </div>
  )
}
