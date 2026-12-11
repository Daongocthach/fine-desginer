import type { ComponentType } from 'react'
import {
  AlignHorizontalJustifyCenter,
  ArrowDownToLine,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Eye,
  EyeOff,
  Focus,
  Grid2x2Plus,
  PencilLine,
  RotateCcw,
  ScanEye,
  Trash2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { selectedObjectId } from '@/features/widgets/utils/model-3d-objects.utils'
import { cn } from '@/utils/cn'
import type { Model3DPartCommands } from '../../hooks/useModel3DPartCommands'
import { formatShortcut, type ShortcutToken } from '../../utils/shortcut.utils'

/** Where the right-click menu of the 3D editor opens, and on what (`key: null` for empty space). */
export interface Model3DMenuTarget {
  x: number
  y: number
  /** Part or object right-clicked (the primary selection), or `null` on empty space. */
  key: string | null
  /** Everything the commands act on (the selection when the right-clicked row is in it). */
  keys: string[]
}

interface MenuItem {
  id: string
  label: string
  icon: ComponentType<{ size?: number; className?: string }>
  shortcut?: ShortcutToken[]
  run: () => void
  hidden?: boolean
  destructive?: boolean
  /** Opens a submenu of these instead of running. */
  children?: MenuItem[]
}

/**
 * Right-click menu of a part or scene object, in the part list and on the
 * model: zoom to it, isolate, hide, rename, copy/paste its settings.
 */
export function Model3DPartMenu({
  target,
  commands,
  onRename,
  onArray,
  onClose,
}: {
  target: Model3DMenuTarget
  commands: Model3DPartCommands
  onRename: (key: string) => void
  /** Opens the dialog that repeats an object in a row. */
  onArray: (objectId: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { key, keys } = target
  const objectId = selectedObjectId(key)
  const isObject = Boolean(objectId)
  const hasKey = key !== null
  const objects = commands.objectCount(keys)
  const allHidden = commands.allHidden(keys)
  const isolated = hasKey && commands.isIsolated(key)
  const canPastePart = commands.canPaste(keys)
  const canPasteObjects = commands.canPasteObjects()
  const label = (name: string) => t(`designer.model3d.editor.actions.${name}`)
  const sections: MenuItem[][] = [
    [
      {
        id: 'focus',
        label: label('focus'),
        icon: Focus,
        shortcut: ['F'],
        run: () => key && commands.focus(key),
        hidden: !hasKey,
      },
      {
        id: 'isolate',
        label: label(isolated ? 'unisolate' : 'isolate'),
        icon: ScanEye,
        shortcut: ['I'],
        run: () => key && commands.toggleIsolate(key),
        hidden: !hasKey || isObject,
      },
      {
        id: 'visible',
        label: label(allHidden ? 'show' : 'hide'),
        icon: allHidden ? Eye : EyeOff,
        shortcut: ['mod', 'shift', 'H'],
        run: () => commands.toggleHidden(keys),
        hidden: !hasKey || isObject,
      },
      { id: 'rename', label: label('rename'), icon: PencilLine, run: () => key && onRename(key), hidden: !hasKey || isObject },
    ],
    [
      {
        id: 'copy',
        label: label('copy'),
        icon: Copy,
        shortcut: ['mod', 'C'],
        run: () => key && commands.copy(key),
        hidden: !hasKey || isObject || !commands.canCopy(key),
      },
      {
        id: 'paste',
        label: label('paste'),
        icon: ClipboardPaste,
        shortcut: ['mod', 'V'],
        run: () => commands.paste(keys),
        hidden: !canPastePart,
      },
      {
        id: 'reset',
        label: label('reset'),
        icon: RotateCcw,
        run: () => commands.reset(keys),
        hidden: !commands.canReset(keys),
      },
    ],
    [
      {
        id: 'copy-objects',
        label: label('copyObjects'),
        icon: Copy,
        shortcut: ['mod', 'C'],
        run: () => commands.copyObjects(keys),
        hidden: !objects,
      },
      {
        id: 'paste-objects',
        label: label('pasteObjects'),
        icon: ClipboardPaste,
        shortcut: canPastePart ? undefined : ['mod', 'V'],
        run: () => commands.pasteObjects(),
        hidden: !canPasteObjects,
      },
      {
        id: 'duplicate',
        label: label('duplicate'),
        icon: CopyPlus,
        shortcut: ['mod', 'D'],
        run: () => commands.duplicate(keys),
        hidden: !objects,
      },
      {
        id: 'array',
        label: label('array'),
        icon: Grid2x2Plus,
        run: () => objectId && onArray(objectId),
        hidden: !isObject,
      },
      {
        id: 'floor',
        label: label('toFloor'),
        icon: ArrowDownToLine,
        run: () => commands.toFloor(keys),
        hidden: !objects,
      },
      {
        id: 'align',
        label: label('align'),
        icon: AlignHorizontalJustifyCenter,
        run: () => undefined,
        hidden: objects < 2,
        children: [
          ...(['x', 'z'] as const).flatMap((axis) =>
            (['min', 'center', 'max'] as const).map((edge) => ({
              id: `align-${axis}-${edge}`,
              label: label(`alignTo.${axis}.${edge}`),
              icon: AlignHorizontalJustifyCenter,
              run: () => commands.align(keys, axis, edge),
            })),
          ),
          ...(['x', 'z'] as const).map((axis) => ({
            id: `distribute-${axis}`,
            label: label(`distribute.${axis}`),
            icon: AlignHorizontalJustifyCenter,
            run: () => commands.distribute(keys, axis),
            hidden: objects < 3,
          })),
        ],
      },
    ],
    [
      {
        id: 'delete',
        label: objects > 1 ? label('deleteObjects') : label('deleteObject'),
        icon: Trash2,
        shortcut: ['⌫'],
        run: () => commands.removeObjects(keys),
        hidden: !objects,
        destructive: true,
      },
    ],
  ]
  const visible = sections.map((items) => items.filter((item) => !item.hidden)).filter((items) => items.length)
  return (
    <DropdownMenu open modal={false} onOpenChange={(open) => !open && onClose()}>
      {/* Zero-size anchor at the pointer; the menu flips and shifts to stay on screen. */}
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden="true"
          tabIndex={-1}
          className="pointer-events-none fixed size-0"
          style={{ left: target.x, top: target.y }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        aria-label={t('designer.model3d.editor.actions.menuLabel')}
        side="bottom"
        align="start"
        sideOffset={0}
        collisionPadding={4}
        onContextMenu={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        className="z-[100] w-56 p-1 shadow-2xl"
      >
        {visible.map((items, index) => (
          <DropdownMenuGroup key={items[0].id}>
            {index > 0 && <DropdownMenuSeparator className="mx-0" />}
            {items.map((item) =>
              item.children ? (
                <DropdownMenuSub key={item.id}>
                  <DropdownMenuSubTrigger className="h-8 gap-2 px-2.5 [&_svg]:size-3.5">
                    <item.icon size={14} className="text-muted-foreground" />
                    <span className="flex-1">{item.label}</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="z-[100] w-52 p-1">
                    {item.children
                      .filter((child) => !child.hidden)
                      .map((child) => (
                        <DropdownMenuItem
                          key={child.id}
                          onSelect={() => {
                            child.run()
                            onClose()
                          }}
                          className="h-8 px-2.5"
                        >
                          {child.label}
                        </DropdownMenuItem>
                      ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              ) : (
                <DropdownMenuItem
                  key={item.id}
                  onSelect={() => {
                    item.run()
                    onClose()
                  }}
                  className={cn(
                    'h-8 gap-2 px-2.5 [&_svg]:size-3.5',
                    item.destructive && 'text-destructive focus:bg-destructive/10 focus:text-destructive',
                  )}
                >
                  <item.icon size={14} className={item.destructive ? 'text-destructive' : 'text-muted-foreground'} />
                  <span className="flex-1">{item.label}</span>
                  {item.shortcut && (
                    <DropdownMenuShortcut className="tracking-normal">{formatShortcut(item.shortcut)}</DropdownMenuShortcut>
                  )}
                </DropdownMenuItem>
              ),
            )}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
