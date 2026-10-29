import { Loader2, Maximize, RotateCcw, Save, X } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { ScrollArea } from '@/common/components/ui/scroll-area'
import { Switch } from '@/common/components/ui/switch'
import type { Model3DViewportHandle } from '@/features/widgets/components/model-3d/Model3DViewport'
import type {
  DesignerWidget,
  Model3DPart,
  Model3DPick,
  Model3DSettings,
  Model3DView,
  WidgetBinding,
  WidgetConfig,
} from '@/features/widgets/types'
import { boundPartKeys, pickedPartKey, withPartStyle } from '@/features/widgets/utils/model-3d.utils'
import { Model3DJointControls, type JointTest } from './Model3DJointControls'
import { Model3DPartBindings } from './Model3DPartBindings'
import { PartList } from './Model3DPartTree'
import { Model3DPlacementControls } from './Model3DPlacementControls'
import { cn } from '@/utils/cn'

const Model3DViewport = lazy(() =>
  import('@/features/widgets/components/model-3d/Model3DViewport').then((module) => ({
    default: module.Model3DViewport,
  })),
)

/** Joint preview at rest (no test motion). */
const JOINT_AT_REST: JointTest = { angle: 0, move: 0 }

const VIEWS: readonly Model3DView[] = ['iso', 'front', 'back', 'left', 'right', 'top']

interface Model3DViewerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Absolute model URL. */
  url?: string
  settings: Model3DSettings
  widget: DesignerWidget
  projectId?: string
  onConfigChange: (patch: WidgetConfig) => void
  onBindingsChange: (bindings: WidgetBinding[]) => void
}

function findPart(parts: readonly Model3DPart[], key: string): Model3DPart | undefined {
  for (const part of parts) {
    if (part.key === key) return part
    const found = findPart(part.children, key)
    if (found) return found
  }
  return undefined
}

/**
 * Designer 3D viewer of a MODEL_3D widget: orbit freely, pick standard views,
 * save the camera the widget starts with, hide or recolour parts, select a
 * part by clicking it on the model, set up its joint (origin, axis, parent
 * joint) and bind its colour, visibility, angle, spin and travel to tags.
 */
export function Model3DViewerDialog({ open, onOpenChange, ...props }: Model3DViewerDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <Model3DViewerBody {...props} />}
    </Dialog>
  )
}

function Model3DViewerBody({
  url,
  settings,
  widget,
  projectId,
  onConfigChange,
  onBindingsChange,
}: Omit<Model3DViewerDialogProps, 'open' | 'onOpenChange'>) {
  const { t } = useTranslation()
  const [handle, setHandle] = useState<Model3DViewportHandle | null>(null)
  const [tree, setTree] = useState<Model3DPart[]>([])
  const [highlight, setHighlight] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [test, setTest] = useState<JointTest>(JOINT_AT_REST)
  // The dialog orbits from the saved camera but never moves it until "Save view".
  const viewerSettings: Model3DSettings = { ...settings, autoRotate: false }
  const hasOverrides = Object.keys(settings.parts).length > 0
  const boundKeys = useMemo(() => boundPartKeys(widget.bindings), [widget.bindings])
  const selectedPart = highlight ? findPart(tree, highlight) : undefined
  const testValues =
    selectedPart && (test.angle !== 0 || test.move !== 0)
      ? { [selectedPart.key]: { angle: test.angle, move: test.move } }
      : undefined

  const select = (key: string | null) => {
    setHighlight(key)
    setPicking(false)
    setTest(JOINT_AT_REST)
  }

  /** A click on the model selects the part (again: its assembly), or places the joint origin while picking. */
  const handlePick = (pick: Model3DPick | null) => {
    if (!picking) {
      select(pick ? pickedPartKey(pick.key, highlight) : null)
      return
    }
    if (!pick || !highlight) return
    onConfigChange({ parts: withPartStyle(settings.parts, highlight, { pivot: pick.point }) })
    setPicking(false)
  }

  const saveView = () => {
    if (!handle) return
    onConfigChange({ camera: handle.getCamera() })
    toast.success(t('designer.model3d.viewer.viewSaved'))
  }

  return (
    <DialogContent className="flex h-[86vh] max-h-[820px] w-[min(1200px,calc(100vw-32px))] max-w-none flex-col gap-0 overflow-hidden p-0">
      <DialogHeader className="px-5 pb-3 pt-5">
        <DialogTitle>{t('designer.model3d.viewer.title')}</DialogTitle>
        <DialogDescription>{t('designer.model3d.viewer.description')}</DialogDescription>
      </DialogHeader>
      <div className="flex min-h-0 flex-1 max-[600px]:flex-col">
        <div className={cn('relative min-h-64 min-w-0 flex-1 bg-muted/30', picking && 'cursor-crosshair')}>
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center text-muted-foreground">
                <Loader2 size={18} className="animate-spin" aria-label={t('widgets.model3d.loading')} />
              </div>
            }
          >
            <Model3DViewport
              url={url}
              settings={viewerSettings}
              interactive
              highlightPart={highlight}
              jointPart={highlight}
              partValues={testValues}
              onPick={handlePick}
              onPartsChange={setTree}
              onReady={setHandle}
            />
          </Suspense>
          <div className="absolute left-3 top-3 flex flex-wrap gap-1">
            {VIEWS.map((view) => (
              <Button
                key={view}
                type="button"
                size="xs"
                variant="outline"
                disabled={!handle}
                onClick={() => handle?.setView(view)}
              >
                {t(`designer.model3d.viewer.views.${view}`)}
              </Button>
            ))}
            <Button type="button" size="xs" variant="outline" disabled={!handle} onClick={() => handle?.fit()}>
              <Maximize size={13} aria-hidden="true" />
              {t('designer.model3d.viewer.fit')}
            </Button>
          </div>
          {picking ? (
            <div
              role="status"
              className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-primary bg-background/95 py-1 pl-3 pr-1 text-xs text-foreground shadow-sm"
            >
              {t('designer.model3d.joint.picking')}
              <Button type="button" size="xs" variant="ghost" onClick={() => setPicking(false)}>
                <X size={12} aria-hidden="true" />
                {t('designer.model3d.joint.cancelPick')}
              </Button>
            </div>
          ) : (
            tree.length > 0 && (
              <p className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-background/80 px-2 py-1 text-3xs text-muted-foreground">
                {t('designer.model3d.viewer.pickHint')}
              </p>
            )
          )}
        </div>
        <aside className="flex w-80 shrink-0 flex-col border-l border-border max-[600px]:h-64 max-[600px]:w-full max-[600px]:border-l-0 max-[600px]:border-t">
          <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
            <span className="text-xs font-semibold text-foreground">{t('designer.model3d.viewer.parts')}</span>
            {hasOverrides && (
              <Button type="button" size="xs" variant="ghost" onClick={() => onConfigChange({ parts: undefined })}>
                <RotateCcw size={12} aria-hidden="true" />
                {t('designer.model3d.viewer.showAll')}
              </Button>
            )}
          </div>
          <ScrollArea className="min-h-0 flex-1">
            <div className="p-1.5">
              <details className="mb-2 rounded-lg border border-border p-2">
                <summary className="cursor-pointer text-xs font-semibold">
                  {t('designer.model3d.scenePlacement')}
                </summary>
                <div className="pt-3">
                  <Model3DPlacementControls settings={settings} onConfigChange={onConfigChange} />
                </div>
              </details>
              {tree.length === 0 ? (
                <p className="px-2 py-3 text-xs text-muted-foreground">{t('designer.model3d.viewer.partsEmpty')}</p>
              ) : (
                <PartList
                  parts={tree}
                  depth={0}
                  settings={settings}
                  boundKeys={boundKeys}
                  highlight={highlight}
                  onHighlight={select}
                  onConfigChange={onConfigChange}
                />
              )}
            </div>
          </ScrollArea>
          {selectedPart ? (
            <ScrollArea className="max-h-[55%] shrink-0">
              <Model3DJointControls
                key={`joint-${selectedPart.key}`}
                part={selectedPart}
                tree={tree}
                settings={settings}
                picking={picking}
                onPickingChange={setPicking}
                test={test}
                onTestChange={setTest}
                onConfigChange={onConfigChange}
              />
              <Model3DPartBindings
                key={selectedPart.key}
                widget={widget}
                part={selectedPart}
                settings={settings}
                projectId={projectId}
                onConfigChange={onConfigChange}
                onBindingsChange={onBindingsChange}
              />
            </ScrollArea>
          ) : (
            tree.length > 0 && (
              <p className="border-t border-border px-3 py-2 text-3xs text-muted-foreground">
                {t('designer.model3d.binding.selectPart')}
              </p>
            )
          )}
          <div className="space-y-2 border-t border-border p-3">
            <label className="flex items-center justify-between gap-2 text-xs text-foreground">
              {t('designer.model3d.showGrid')}
              <Switch
                size="sm"
                checked={settings.showGrid}
                onCheckedChange={(showGrid) => onConfigChange({ showGrid })}
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-xs text-foreground">
              {t('designer.model3d.wireframe')}
              <Switch
                size="sm"
                checked={settings.wireframe}
                onCheckedChange={(wireframe) => onConfigChange({ wireframe })}
              />
            </label>
            <Button type="button" className="w-full" disabled={!handle} onClick={saveView}>
              <Save size={14} aria-hidden="true" />
              {t('designer.model3d.viewer.saveView')}
            </Button>
          </div>
        </aside>
      </div>
    </DialogContent>
  )
}
