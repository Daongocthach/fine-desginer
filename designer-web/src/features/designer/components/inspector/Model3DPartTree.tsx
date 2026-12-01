import { ChevronDown, ChevronRight, Eye, EyeOff, Link2, RotateCcw } from 'lucide-react'
import { memo, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { Model3DPart, Model3DSettings, WidgetConfig } from '@/features/widgets/types'
import { withPartStyle } from '@/features/widgets/utils/model-3d.utils'
import { useStableCallback } from '@/hooks/useStableCallback'
import { cn } from '@/utils/cn'

interface PartListProps {
  parts: Model3DPart[]
  depth: number
  settings: Model3DSettings
  boundKeys: ReadonlySet<string>
  highlight: string | null
  onHighlight: (key: string | null) => void
  onConfigChange: (patch: WidgetConfig) => void
}

/** What a row draws from; rows re-render only when part, depth, highlight or revision change. */
interface RowProps extends Omit<PartListProps, 'parts'> {
  part: Model3DPart
  /** Changes with any part style or bound part: settings and bound keys are compared through it. */
  revision: string
}

/** Selected key when it is `key` or lies below it, else `null` (other rows need not re-render). */
function rowHighlight(highlight: string | null, key: string) {
  return highlight && (highlight === key || highlight.startsWith(`${key}/`)) ? highlight : null
}

/** Part tree of the 3D viewer: select, hide and recolour parts. Large CAD trees have thousands of rows. */
export function PartList({ parts, onHighlight, onConfigChange, ...rest }: PartListProps) {
  // Stable callbacks: memoised rows that skip a render still call the latest ones.
  const highlightPart = useStableCallback(onHighlight)
  const changeConfig = useStableCallback(onConfigChange)
  const revision = `${JSON.stringify(rest.settings.parts)}|${[...rest.boundKeys].sort().join(',')}`
  return <Rows parts={parts} {...rest} onHighlight={highlightPart} onConfigChange={changeConfig} revision={revision} />
}

function Rows({ parts, ...rest }: Omit<RowProps, 'part'> & { parts: Model3DPart[] }) {
  return (
    <ul role={rest.depth === 0 ? 'tree' : 'group'} className="space-y-px">
      {parts.map((part) => (
        <PartRow key={part.key} part={part} {...rest} highlight={rowHighlight(rest.highlight, part.key)} />
      ))}
    </ul>
  )
}

const sameRow = (before: RowProps, after: RowProps) =>
  before.part === after.part &&
  before.depth === after.depth &&
  before.highlight === after.highlight &&
  before.revision === after.revision

const PartRow = memo(function PartRow({
  part,
  depth,
  settings,
  boundKeys,
  highlight,
  onHighlight,
  onConfigChange,
  revision,
}: RowProps) {
  const { t } = useTranslation()
  // Assemblies start open two levels deep, and open when a part inside is selected (clicked on the model).
  const [expanded, setExpanded] = useState(depth < 2)
  const [revealed, setRevealed] = useState<string | null>(null)
  if (highlight && highlight !== revealed && highlight.startsWith(`${part.key}/`)) {
    setRevealed(highlight)
    setExpanded(true)
  }
  const rowRef = useRef<HTMLDivElement>(null)
  const style = settings.parts[part.key] ?? {}
  const hidden = style.visible === false
  const selected = highlight === part.key
  const name = part.name
  useEffect(() => {
    if (selected) rowRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [selected])
  const setStyle = (patch: { visible?: boolean; color?: string }) =>
    onConfigChange({ parts: withPartStyle(settings.parts, part.key, patch) })
  return (
    <li role="treeitem" aria-expanded={part.children.length ? expanded : undefined} aria-selected={selected}>
      <div
        ref={rowRef}
        className={cn(
          'flex h-7 items-center gap-0.5 rounded-md pr-1 text-xs',
          selected ? 'bg-primary/10 text-primary' : 'hover:bg-accent',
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
        <SimpleTooltip content={name}>
          <Button
            type="button"
            variant="ghost"
            className={cn(
              'h-6 min-w-0 flex-1 justify-start px-1 text-xs font-normal shadow-none',
              hidden && 'line-through',
            )}
            onClick={() => onHighlight(selected ? null : part.key)}
          >
            <span className="truncate">{name}</span>
            {boundKeys.has(part.key) && (
              <Link2 size={11} className="shrink-0 text-primary" aria-label={t('designer.model3d.binding.bound')} />
            )}
          </Button>
        </SimpleTooltip>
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
        <Rows
          parts={part.children}
          depth={depth + 1}
          settings={settings}
          boundKeys={boundKeys}
          highlight={highlight}
          onHighlight={onHighlight}
          onConfigChange={onConfigChange}
          revision={revision}
        />
      )}
    </li>
  )
}, sameRow)
