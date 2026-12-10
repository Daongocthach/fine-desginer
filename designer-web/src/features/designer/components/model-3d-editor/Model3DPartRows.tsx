import { Box, Boxes, Eye, EyeOff } from 'lucide-react'
import { memo, useEffect, useRef, useState, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SidebarCaret } from '@/common/components/ui/sidebar-panel'
import { sidebarRowClass } from '@/common/components/ui/sidebar-panel.styles'
import type { Model3DPart, Model3DSettings } from '@/features/widgets/types'
import { hasJoint, partDisplayName, type PartMatch } from '@/features/widgets/utils/model-3d-editor.utils'
import { useStableCallback } from '@/hooks/useStableCallback'
import { cn } from '@/utils/cn'
import { InspectorIconButton } from '../inspector/InspectorButtons'

export interface PartRowHandlers {
  /** Click: `additive` (Ctrl/Cmd/Shift) adds the part to the selection or takes it out. */
  onSelect: (key: string, additive: boolean) => void
  onFocus: (key: string) => void
  onHover: (key: string | null) => void
  onMenu: (key: string, x: number, y: number) => void
  onToggleHidden: (key: string) => void
}

interface RowsProps extends PartRowHandlers {
  settings: Pick<Model3DSettings, 'parts' | 'partNames'>
  boundCounts: ReadonlyMap<string, number>
  selectedKeys: readonly string[]
}

/** Selected keys at or below `key`, joined (other rows need not re-render). */
function rowSelection(selectedKeys: readonly string[], key: string) {
  return selectedKeys.filter((item) => item === key || item.startsWith(`${key}/`)).join('|')
}

/** Stable handlers: memoised rows that skip a render still call the latest ones. */
function useStableHandlers(props: PartRowHandlers): PartRowHandlers {
  return {
    onSelect: useStableCallback(props.onSelect),
    onFocus: useStableCallback(props.onFocus),
    onHover: useStableCallback(props.onHover),
    onMenu: useStableCallback(props.onMenu),
    onToggleHidden: useStableCallback(props.onToggleHidden),
  }
}

/** Part tree of the 3D editor, laid out like the designer's sidebar lists. Large CAD trees have thousands of rows. */
export function PartTree({ tree, ...props }: RowsProps & { tree: Model3DPart[] }) {
  const handlers = useStableHandlers(props)
  const revision = `${JSON.stringify(props.settings.parts)}|${JSON.stringify(props.settings.partNames)}|${[
    ...props.boundCounts,
  ].join(',')}`
  return (
    <ul role="tree" className="space-y-px">
      {tree.map((part) => (
        <TreeRow
          key={part.key}
          part={part}
          depth={0}
          {...props}
          {...handlers}
          selection={rowSelection(props.selectedKeys, part.key)}
          revision={revision}
        />
      ))}
    </ul>
  )
}

/** Search or filter results: matching parts flat, each with the assemblies above it. */
export function PartMatches({ matches, ...props }: RowsProps & { matches: PartMatch[] }) {
  const handlers = useStableHandlers(props)
  return (
    <ul role="listbox" aria-multiselectable="true" className="space-y-px">
      {matches.map(({ part, path }) => (
        <li key={part.key} role="option" aria-selected={props.selectedKeys.includes(part.key)}>
          <PartRowBody
            part={part}
            depth={0}
            settings={props.settings}
            boundCount={props.boundCounts.get(part.key) ?? 0}
            selected={props.selectedKeys.includes(part.key)}
            subtitle={path.join(' › ')}
            {...handlers}
          />
        </li>
      ))}
    </ul>
  )
}

interface TreeRowProps extends Omit<RowsProps, 'selectedKeys'> {
  part: Model3DPart
  depth: number
  selectedKeys: readonly string[]
  /** Selected keys at or below this row (`rowSelection`). */
  selection: string
  /** Changes with any part style, name or bound tag. */
  revision: string
}

const sameRow = (before: TreeRowProps, after: TreeRowProps) =>
  before.part === after.part &&
  before.depth === after.depth &&
  before.selection === after.selection &&
  before.revision === after.revision

const TreeRow = memo(function TreeRow(props: TreeRowProps) {
  const { part, depth, selection, selectedKeys } = props
  // Assemblies start open two levels deep, and open when a part inside is selected (clicked on the model).
  const [expanded, setExpanded] = useState(depth < 1)
  const [revealed, setRevealed] = useState('')
  const inside = selection.split('|').find((key) => key.startsWith(`${part.key}/`))
  if (inside && inside !== revealed) {
    setRevealed(inside)
    setExpanded(true)
  }
  const selected = selection.split('|').includes(part.key)
  return (
    <li role="treeitem" aria-expanded={part.children.length ? expanded : undefined} aria-selected={selected}>
      <PartRowBody
        part={part}
        depth={depth}
        settings={props.settings}
        boundCount={props.boundCounts.get(part.key) ?? 0}
        selected={selected}
        expanded={part.children.length ? expanded : undefined}
        onExpand={() => setExpanded((value) => !value)}
        onSelect={props.onSelect}
        onFocus={props.onFocus}
        onHover={props.onHover}
        onMenu={props.onMenu}
        onToggleHidden={props.onToggleHidden}
      />
      {expanded && part.children.length > 0 && (
        <ul role="group" className="space-y-px">
          {part.children.map((child) => (
            <TreeRow
              key={child.key}
              {...props}
              part={child}
              depth={depth + 1}
              selection={rowSelection(selectedKeys, child.key)}
            />
          ))}
        </ul>
      )}
    </li>
  )
}, sameRow)

function PartRowBody({
  part,
  depth,
  settings,
  boundCount,
  selected,
  subtitle,
  expanded,
  onExpand,
  onSelect,
  onFocus,
  onHover,
  onMenu,
  onToggleHidden,
}: PartRowHandlers & {
  part: Model3DPart
  depth: number
  settings: RowsProps['settings']
  boundCount: number
  selected: boolean
  /** Second line instead of the part's facts (search results: its assembly path). */
  subtitle?: string
  /** Assemblies: whether its children show; `undefined` for a single part. */
  expanded?: boolean
  onExpand?: () => void
}) {
  const { t } = useTranslation()
  const rowRef = useRef<HTMLDivElement>(null)
  const style = settings.parts[part.key]
  const hidden = style?.visible === false
  const name = partDisplayName(part, settings.partNames)
  useEffect(() => {
    if (selected) rowRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [selected])
  const facts = [
    part.children.length
      ? t('designer.model3d.editor.meta.assembly', { count: part.children.length })
      : t('designer.model3d.editor.meta.part'),
    hasJoint(style) && t('designer.model3d.editor.meta.joint'),
    boundCount > 0 && t('designer.model3d.editor.meta.tags', { count: boundCount }),
    hidden && t('designer.model3d.editor.meta.hidden'),
  ].filter(Boolean)
  const openMenu = (event: MouseEvent) => {
    event.preventDefault()
    onMenu(part.key, event.clientX, event.clientY)
  }
  return (
    <div
      ref={rowRef}
      className={cn('group flex items-center gap-0.5 pr-1', sidebarRowClass(selected), hidden && 'opacity-60')}
      style={{ paddingLeft: depth * 14 }}
      onMouseEnter={() => onHover(part.key)}
      onMouseLeave={() => onHover(null)}
      onContextMenu={openMenu}
    >
      {expanded === undefined ? (
        <span className="w-5 shrink-0" />
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="size-5 shrink-0 hover:bg-transparent"
          aria-label={t(expanded ? 'designer.model3d.viewer.collapse' : 'designer.model3d.viewer.expand', { name })}
          onClick={onExpand}
        >
          <SidebarCaret open={expanded} />
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        className="h-auto min-w-0 flex-1 justify-start gap-2 px-1 py-1.5 text-left hover:bg-transparent active:scale-100"
        onClick={(event) => onSelect(part.key, event.ctrlKey || event.metaKey || event.shiftKey)}
        onDoubleClick={() => onFocus(part.key)}
      >
        <span
          className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded-full [&_svg]:size-3.5',
            part.children.length ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
          )}
          style={style?.color ? { backgroundColor: `${style.color}33`, color: style.color } : undefined}
        >
          {part.children.length ? <Boxes aria-hidden="true" /> : <Box aria-hidden="true" />}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'block truncate text-xs',
              selected ? 'font-semibold text-primary' : 'font-medium',
              hidden && 'line-through',
            )}
          >
            {name}
          </span>
          <span className="block truncate text-3xs font-normal text-muted-foreground">
            {subtitle || facts.join(' · ')}
          </span>
        </span>
      </Button>
      <InspectorIconButton
        type="button"
        className={cn('shrink-0', !hidden && 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100')}
        aria-label={t(hidden ? 'designer.model3d.viewer.showPart' : 'designer.model3d.viewer.hidePart', { name })}
        onClick={() => onToggleHidden(part.key)}
      >
        {hidden ? <EyeOff size={12} /> : <Eye size={12} />}
      </InspectorIconButton>
    </div>
  )
}
