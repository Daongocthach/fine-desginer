import { Box, Loader2 } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { resolveApiAssetUrl } from '@/services/api'
import type { WidgetComponentProps } from '../types'
import { model3DSettings, partBoundValues } from '../utils/model-3d.utils'

// three.js is large: only screens with a 3D widget download it.
const Model3DViewport = lazy(() =>
  import('./model-3d/Model3DViewport').then((module) => ({ default: module.Model3DViewport })),
)

/**
 * MODEL_3D: a 3D model on a grid. In the designer it shows the saved camera and
 * leaves the mouse to the canvas (the viewer dialog of the inspector orbits);
 * in preview/runtime the operator can orbit, zoom and pan when allowed. Tags
 * bound to `part_<path>_<color|visible|angle|spin>` drive single parts.
 */
export function Model3DWidget({ widget, runtime, values }: WidgetComponentProps) {
  const { t } = useTranslation()
  const settings = model3DSettings(widget.config)
  const url = settings.modelUrl ? resolveApiAssetUrl(settings.modelUrl) : undefined
  return (
    <div className="relative h-full w-full overflow-hidden">
      <Suspense
        fallback={
          <div className="flex h-full w-full items-center justify-center text-muted-foreground">
            <Loader2 size={16} className="animate-spin" aria-label={t('widgets.model3d.loading')} />
          </div>
        }
      >
        <Model3DViewport
          url={url}
          settings={settings}
          partValues={partBoundValues(values)}
          interactive={Boolean(runtime) && settings.allowOrbit}
        />
      </Suspense>
      {!url && !runtime && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-3 text-center text-xs text-muted-foreground">
          <Box size={22} aria-hidden="true" />
          <span className="font-medium text-foreground/80">{t('widgets.model3d.emptyTitle')}</span>
          <span>{t('widgets.model3d.emptyHint')}</span>
        </div>
      )}
    </div>
  )
}
