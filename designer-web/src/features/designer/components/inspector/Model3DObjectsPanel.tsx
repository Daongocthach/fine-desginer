import { Box, Circle, Cylinder, Package, Plus, Waypoints } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { useModel3DEditorStore } from '@/features/widgets/stores/model-3d-editor.store'
import type { Model3DObject, Model3DObjectKind } from '@/features/widgets/types'
import { objectSelectionKey } from '@/features/widgets/utils/model-3d-objects.utils'
import { MODEL_FILE_ACCEPT } from '@/features/widgets/utils/model-3d.utils'
import { cn } from '@/utils/cn'
import { InspectorHint } from './InspectorControls'

const KIND_ICONS: Record<Model3DObjectKind, ReactNode> = {
  box: <Box size={12} aria-hidden="true" />,
  cylinder: <Cylinder size={12} aria-hidden="true" />,
  sphere: <Circle size={12} aria-hidden="true" />,
  conveyor: <Waypoints size={12} aria-hidden="true" />,
  model: <Package size={12} aria-hidden="true" />,
}

interface Model3DObjectsPanelProps {
  widgetId: string
  objects: readonly Model3DObject[]
  selectedKey: string | null
  full: boolean
  onAdd: (kind: Exclude<Model3DObjectKind, 'model'>) => void
  onAddModel: (file: File) => void
}

/** Objects added to the 3D scene: the list (click to select) and the add menu. */
export function Model3DObjectsPanel({
  widgetId,
  objects,
  selectedKey,
  full,
  onAdd,
  onAddModel,
}: Model3DObjectsPanelProps) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const kinds = ['box', 'cylinder', 'sphere', 'conveyor'] as const
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-foreground">{t('designer.model3d.objects.title')}</p>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="xs" variant="outline" disabled={full}>
              <Plus size={12} aria-hidden="true" />
              {t('designer.model3d.objects.add')}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {kinds.map((kind) => (
              <DropdownMenuItem key={kind} onSelect={() => onAdd(kind)}>
                {KIND_ICONS[kind]}
                {t(`designer.model3d.objects.kinds.${kind}`)}
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem onSelect={() => inputRef.current?.click()}>
              {KIND_ICONS.model}
              {t('designer.model3d.objects.kinds.model')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <input
          ref={inputRef}
          type="file"
          accept={MODEL_FILE_ACCEPT}
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) onAddModel(file)
          }}
        />
      </div>
      {objects.length ? (
        <ul className="space-y-0.5">
          {objects.map((object) => {
            const key = objectSelectionKey(object.id)
            return (
              <li key={object.id}>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  className={cn(
                    'h-7 w-full justify-start gap-1.5',
                    selectedKey === key && 'bg-primary/10 text-primary',
                  )}
                  onClick={() => useModel3DEditorStore.getState().select(widgetId, key)}
                >
                  {KIND_ICONS[object.kind]}
                  <span className="truncate">
                    {object.name ?? t(`designer.model3d.objects.kinds.${object.kind}`)} · {object.id}
                  </span>
                </Button>
              </li>
            )
          })}
        </ul>
      ) : (
        <InspectorHint>{t('designer.model3d.objects.empty')}</InspectorHint>
      )}
    </div>
  )
}
