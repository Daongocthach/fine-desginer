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
import { sidebarRowClass } from '@/common/components/ui/sidebar-panel.styles'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { Model3DObject, Model3DObjectKind, WidgetBinding } from '@/features/widgets/types'
import { objectSelectionKey, parseObjectBindingProperty } from '@/features/widgets/utils/model-3d-objects.utils'
import { MODEL_FILE_ACCEPT } from '@/features/widgets/utils/model-3d.utils'
import { cn } from '@/utils/cn'
import type { PartRowHandlers } from './Model3DPartRows'

const OBJECT_KIND_ICONS: Record<Model3DObjectKind, ReactNode> = {
  box: <Box aria-hidden="true" />,
  cylinder: <Cylinder aria-hidden="true" />,
  sphere: <Circle aria-hidden="true" />,
  conveyor: <Waypoints aria-hidden="true" />,
  model: <Package aria-hidden="true" />,
}

const PRIMITIVES = ['box', 'cylinder', 'sphere', 'conveyor'] as const

/** "+" of the Objects tab: a primitive, a conveyor or another uploaded model. */
export function AddObjectMenu({
  disabled,
  onAdd,
  onAddModel,
}: {
  disabled: boolean
  onAdd: (kind: (typeof PRIMITIVES)[number]) => void
  onAddModel: (file: File) => void
}) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const label = t('designer.model3d.editor.addObject')
  return (
    <>
      <DropdownMenu>
        <SimpleTooltip content={label}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="shrink-0 text-muted-foreground hover:text-foreground"
              aria-label={label}
              disabled={disabled}
            >
              <Plus className="size-4" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
        </SimpleTooltip>
        <DropdownMenuContent align="end" className="[&_svg]:size-3.5">
          {PRIMITIVES.map((kind) => (
            <DropdownMenuItem key={kind} onSelect={() => onAdd(kind)}>
              {OBJECT_KIND_ICONS[kind]}
              {t(`designer.model3d.objects.kinds.${kind}`)}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem onSelect={() => inputRef.current?.click()}>
            {OBJECT_KIND_ICONS.model}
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
    </>
  )
}

/** Objects added to the scene, as two-line rows (kind icon, name, kind and bound tags). */
export function ObjectRows({
  objects,
  bindings,
  selectedKeys,
  onSelect,
  onFocus,
  onMenu,
}: Pick<PartRowHandlers, 'onSelect' | 'onFocus' | 'onMenu'> & {
  objects: readonly Model3DObject[]
  bindings: readonly WidgetBinding[] | undefined
  selectedKeys: readonly string[]
}) {
  const { t } = useTranslation()
  if (!objects.length)
    return <p className="px-3 py-6 text-center text-xs text-muted-foreground">{t('designer.model3d.editor.objectsEmpty')}</p>
  return (
    <ul role="listbox" aria-multiselectable="true" className="space-y-px">
      {objects.map((object) => {
        const key = objectSelectionKey(object.id)
        const selected = selectedKeys.includes(key)
        const tags = (bindings ?? []).filter(
          (binding) => binding.tagId && parseObjectBindingProperty(binding.property)?.id === object.id,
        ).length
        const kind = t(`designer.model3d.objects.kinds.${object.kind}`)
        return (
          <li key={object.id} role="option" aria-selected={selected}>
            <Button
              type="button"
              variant="ghost"
              className={cn(
                'h-auto w-full justify-start gap-2 px-2 py-1.5 text-left active:scale-100',
                sidebarRowClass(selected),
              )}
              onClick={(event) => onSelect(key, event.ctrlKey || event.metaKey || event.shiftKey)}
              onDoubleClick={() => onFocus(key)}
              onContextMenu={(event) => {
                event.preventDefault()
                onMenu(key, event.clientX, event.clientY)
              }}
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary [&_svg]:size-3.5">
                {OBJECT_KIND_ICONS[object.kind]}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn('block truncate text-xs', selected ? 'font-semibold text-primary' : 'font-medium')}>
                  {object.name ?? `${kind} ${object.id}`}
                </span>
                <span className="block truncate text-3xs font-normal text-muted-foreground">
                  {[kind, tags > 0 && t('designer.model3d.editor.meta.tags', { count: tags })].filter(Boolean).join(' · ')}
                </span>
              </span>
            </Button>
          </li>
        )
      })}
    </ul>
  )
}
