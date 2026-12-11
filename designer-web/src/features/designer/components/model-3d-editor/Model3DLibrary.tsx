import {
  ArrowLeftRight,
  Blend,
  Bot,
  Box,
  Circle,
  Cog,
  CornerDownRight,
  Cylinder,
  Database,
  Fan,
  Gauge,
  GitFork,
  Grid3x3,
  Minus,
  Package,
  Server,
  Siren,
  SlidersHorizontal,
  Thermometer,
  Upload,
  Warehouse,
  Waypoints,
  type LucideIcon,
} from 'lucide-react'
import { useMemo, useRef, type DragEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { Model3DEquipmentKind } from '@/features/widgets/types'
import { MODEL_FILE_ACCEPT } from '@/features/widgets/utils/model-3d.utils'
import { useEquipmentKinds } from '../../hooks/useEquipmentKinds'
import { MODEL3D_COMPONENT_MIME, type Model3DLibraryItem } from '../../utils/model-3d-equipment.utils'

const BASIC_ITEMS: { kind: 'box' | 'cylinder' | 'sphere' | 'conveyor'; icon: LucideIcon }[] = [
  { kind: 'box', icon: Box },
  { kind: 'cylinder', icon: Cylinder },
  { kind: 'sphere', icon: Circle },
  { kind: 'conveyor', icon: Waypoints },
]

const KIND_ICONS: Record<string, LucideIcon> = {
  tank: Database,
  silo: Warehouse,
  mixer: Blend,
  heat_exchanger: Thermometer,
  pump: Cog,
  pipe: Minus,
  elbow: CornerDownRight,
  tee: GitFork,
  valve: SlidersHorizontal,
  motor: Cog,
  fan: Fan,
  conveyor: Waypoints,
  robot_arm: Bot,
  cylinder: ArrowLeftRight,
  cabinet: Server,
  stack_light: Siren,
  sensor: Gauge,
  platform: Grid3x3,
}

const CATEGORY_ORDER = ['process', 'piping', 'valves', 'drives', 'conveying', 'motion', 'electrical', 'structure']

function Tile({
  item,
  icon: Icon,
  label,
  title,
  disabled,
  onAdd,
}: {
  item: Model3DLibraryItem
  icon: LucideIcon
  label: string
  title?: string
  disabled: boolean
  onAdd: (item: Model3DLibraryItem) => void
}) {
  const onDragStart = (event: DragEvent) => {
    event.dataTransfer.setData(MODEL3D_COMPONENT_MIME, JSON.stringify(item))
    event.dataTransfer.effectAllowed = 'copy'
  }
  const tile = (
    <Button
      type="button"
      variant="ghost"
      draggable={!disabled}
      disabled={disabled}
      onDragStart={onDragStart}
      onClick={() => onAdd(item)}
      className="flex h-auto flex-col items-center gap-1 rounded-md border border-border/60 bg-background px-1 py-2 text-center active:scale-100 hover:border-primary/40 hover:bg-primary/5"
    >
      <span className="flex size-8 items-center justify-center rounded-md bg-primary/10 text-primary">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <span className="line-clamp-2 w-full text-3xs leading-tight font-medium whitespace-normal">{label}</span>
    </Button>
  )
  return title ? <SimpleTooltip content={title}>{tile}</SimpleTooltip> : tile
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h3 className="px-1 text-2xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      <div className="grid grid-cols-3 gap-1.5">{children}</div>
    </section>
  )
}

/**
 * Component library of the 3D editor: basic shapes and parametric equipment
 * (tanks, pumps, valves, pipes, signal towers…). Click a tile to add it beside
 * the model, or drag it onto the view to drop it where the pointer is.
 */
export function Model3DLibrary({
  projectId,
  disabled,
  query,
  onAdd,
  onAddModel,
}: {
  projectId: string | undefined
  disabled: boolean
  query: string
  onAdd: (item: Model3DLibraryItem) => void
  onAddModel: (file: File) => void
}) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const kinds = useEquipmentKinds(projectId)
  const needle = query.trim().toLowerCase()
  const kindLabel = (kind: string) => t(`designer.model3d.library.kinds.${kind}`, { defaultValue: kind })
  const matches = (label: string) => !needle || label.toLowerCase().includes(needle)
  const groups = useMemo(() => {
    const byCategory = new Map<string, Model3DEquipmentKind[]>()
    for (const kind of kinds.data ?? []) byCategory.set(kind.category, [...(byCategory.get(kind.category) ?? []), kind])
    const rank = (category: string) => {
      const index = CATEGORY_ORDER.indexOf(category)
      return index < 0 ? CATEGORY_ORDER.length : index
    }
    return [...byCategory.entries()].sort(([a], [b]) => rank(a) - rank(b))
  }, [kinds.data])
  const basics = BASIC_ITEMS.filter(({ kind }) => matches(t(`designer.model3d.objects.kinds.${kind}`)))

  return (
    <div className="space-y-3 pb-2">
      <p className="px-1 text-3xs text-muted-foreground">{t('designer.model3d.library.hint')}</p>
      {(basics.length > 0 || matches(t('designer.model3d.objects.kinds.model'))) && (
        <Section title={t('designer.model3d.library.categories.basic')}>
          {basics.map(({ kind, icon }) => (
            <Tile
              key={kind}
              item={{ type: 'object', kind }}
              icon={icon}
              label={t(`designer.model3d.objects.kinds.${kind}`)}
              disabled={disabled}
              onAdd={onAdd}
            />
          ))}
          {matches(t('designer.model3d.objects.kinds.model')) && (
            <Button
              type="button"
              variant="ghost"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
              className="flex h-auto flex-col items-center gap-1 rounded-md border border-dashed border-border px-1 py-2 active:scale-100"
            >
              <span className="flex size-8 items-center justify-center rounded-md bg-muted text-muted-foreground">
                <Upload className="size-4" aria-hidden="true" />
              </span>
              <span className="text-3xs leading-tight font-medium whitespace-normal">
                {t('designer.model3d.library.upload')}
              </span>
            </Button>
          )}
        </Section>
      )}
      {kinds.isLoading && (
        <p className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
          <Spinner className="size-3.5" />
          {t('designer.model3d.library.loading')}
        </p>
      )}
      {kinds.isError && <p className="px-1 text-xs text-destructive">{t('designer.model3d.library.loadFailed')}</p>}
      {groups.map(([category, items]) => {
        const shown = items.filter((item) => matches(kindLabel(item.kind)))
        if (!shown.length) return null
        return (
          <Section key={category} title={t(`designer.model3d.library.categories.${category}`, { defaultValue: category })}>
            {shown.map((item) => (
              <Tile
                key={item.kind}
                item={{ type: 'equipment', kind: item.kind }}
                icon={KIND_ICONS[item.kind] ?? Package}
                label={kindLabel(item.kind)}
                title={t(`designer.model3d.library.summaries.${item.kind}`, { defaultValue: item.summary })}
                disabled={disabled || !projectId}
                onAdd={onAdd}
              />
            ))}
          </Section>
        )
      })}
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
  )
}
