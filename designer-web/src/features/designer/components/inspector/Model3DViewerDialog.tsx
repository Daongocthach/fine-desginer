import { ChevronDown, ChevronRight, Eye, EyeOff, Link2, Loader2, Maximize, RotateCcw, Save } from 'lucide-react'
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
  Model3DSettings,
  Model3DView,
  WidgetBinding,
  WidgetConfig,
} from '@/features/widgets/types'
import { boundPartKeys, withPartStyle } from '@/features/widgets/utils/model-3d.utils'
import { Model3DPartBindings } from './Model3DPartBindings'
import { Model3DPlacementControls } from './Model3DPlacementControls'
import { cn } from '@/utils/cn'

const Model3DViewport = lazy(() =>
  import('@/features/widgets/components/model-3d/Model3DViewport').then((module) => ({
    default: module.Model3DViewport,
  })),
)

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
 * save the camera the widget starts with, hide or recolour parts and bind a
 * selected part's colour, visibility, angle and spin to tags.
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
  // The dialog orbits from the saved camera but never moves it until "Save view".
  const viewerSettings: Model3DSettings = { ...settings, autoRotate: false }
  const hasOverrides = Object.keys(settings.parts).length > 0
  const boundKeys = useMemo(() => boundPartKeys(widget.bindings), [widget.bindings])
  const selectedPart = highlight ? findPart(tree, highlight) : undefined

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
        <div className="relative min-h-64 min-w-0 flex-1 bg-muted/30">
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
                  onHighlight={setHighlight}
                  onConfigChange={onConfigChange}
                />
              )}
            </div>
          </ScrollArea>
          {selectedPart ? (
            <ScrollArea className="max-h-[45%] shrink-0">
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

interface PartListProps {
  parts: Model3DPart[]
  depth: number
  settings: Model3DSettings
  boundKeys: ReadonlySet<string>
  highlight: string | null
  onHighlight: (key: string | null) => void
  onConfigChange: (patch: WidgetConfig) => void
}

function PartList({ parts, ...rest }: PartListProps) {
  return (
    <ul role={rest.depth === 0 ? 'tree' : 'group'} className="space-y-px">
      {parts.map((part) => (
        <PartRow key={part.key} part={part} {...rest} />
      ))}
    </ul>
  )
}

function PartRow({
  part,
  depth,
  settings,
  boundKeys,
  highlight,
  onHighlight,
  onConfigChange,
}: { part: Model3DPart } & Omit<PartListProps, 'parts'>) {
  const { t } = useTranslation()
  // Assemblies start open two levels deep.
  const [expanded, setExpanded] = useState(depth < 2)
  const style = settings.parts[part.key] ?? {}
  const hidden = style.visible === false
  const selected = highlight === part.key
  const name = part.name
  const setStyle = (patch: { visible?: boolean; color?: string }) =>
    onConfigChange({ parts: withPartStyle(settings.parts, part.key, patch) })
  return (
    <li role="treeitem" aria-expanded={part.children.length ? expanded : undefined} aria-selected={selected}>
      <div
        className={cn(
          'flex h-7 items-center gap-0.5 rounded-md pr-1 text-xs',
          selected ? 'bg-primary/10 text-primary' : 'hover:bg-muted',
          hidden && 'text-muted-foreground',
        )}
        style={{ paddingLeft: depth * 12 }}
      >
        {part.children.length ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="h-6 w-6"
            aria-label={t(expanded ? 'designer.model3d.viewer.collapse' : 'designer.model3d.viewer.expand', { name })}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </Button>
        ) : (
          <span className="w-6 shrink-0" />
        )}
        <Button
          type="button"
          variant="ghost"
          className={cn(
            'h-6 min-w-0 flex-1 justify-start px-1 text-xs font-normal shadow-none',
            hidden && 'line-through',
          )}
          title={name}
          onClick={() => onHighlight(selected ? null : part.key)}
        >
          <span className="truncate">{name}</span>
          {boundKeys.has(part.key) && (
            <Link2 size={11} className="shrink-0 text-primary" aria-label={t('designer.model3d.binding.bound')} />
          )}
        </Button>
        <input
          type="color"
          aria-label={t('designer.model3d.viewer.partColor', { name })}
          value={style.color ?? '#b8bfcc'}
          onChange={(event) => setStyle({ color: event.target.value })}
          className={cn(
            'h-5 w-5 shrink-0 cursor-pointer rounded border border-border bg-transparent p-0',
            !style.color && 'opacity-40',
          )}
        />
        {style.color && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="h-6 w-6"
            aria-label={t('designer.model3d.viewer.resetPart', { name })}
            onClick={() => setStyle({ color: undefined })}
          >
            <RotateCcw size={11} />
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="h-6 w-6"
          aria-label={t(hidden ? 'designer.model3d.viewer.showPart' : 'designer.model3d.viewer.hidePart', { name })}
          onClick={() => setStyle({ visible: hidden })}
        >
          {hidden ? <EyeOff size={12} /> : <Eye size={12} />}
        </Button>
      </div>
      {expanded && part.children.length > 0 && (
        <PartList
          parts={part.children}
          depth={depth + 1}
          settings={settings}
          boundKeys={boundKeys}
          highlight={highlight}
          onHighlight={onHighlight}
          onConfigChange={onConfigChange}
        />
      )}
    </li>
  )
}
