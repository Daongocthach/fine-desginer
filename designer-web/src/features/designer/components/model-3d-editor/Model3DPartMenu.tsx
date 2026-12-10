import type { ComponentType } from 'react'
import { ClipboardPaste, Copy, Eye, EyeOff, Focus, PencilLine, RotateCcw, ScanEye, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { selectedObjectId } from '@/features/widgets/utils/model-3d-objects.utils'
import { cn } from '@/utils/cn'
import type { Model3DPartCommands } from '../../hooks/useModel3DPartCommands'
import { formatShortcut, type ShortcutToken } from '../../utils/shortcut.utils'

/** Where the right-click menu of the 3D editor opens, and on what. */
export interface Model3DMenuTarget {
  x: number
  y: number
  /** Part or object right-clicked (the primary selection). */
  key: string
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
}

/**
 * Right-click menu of a part or scene object, in the part list and on the
 * model: zoom to it, isolate, hide, rename, copy/paste its settings.
 */
export function Model3DPartMenu({
  target,
  commands,
  onRename,
  onClose,
}: {
  target: Model3DMenuTarget
  commands: Model3DPartCommands
  onRename: (key: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { key, keys } = target
  const isObject = Boolean(selectedObjectId(key))
  const allHidden = commands.allHidden(keys)
  const isolated = commands.isIsolated(key)
  const label = (name: string) => t(`designer.model3d.editor.actions.${name}`)
  const sections: MenuItem[][] = [
    [
      { id: 'focus', label: label('focus'), icon: Focus, shortcut: ['F'], run: () => commands.focus(key) },
      {
        id: 'isolate',
        label: label(isolated ? 'unisolate' : 'isolate'),
        icon: ScanEye,
        shortcut: ['I'],
        run: () => commands.toggleIsolate(key),
        hidden: isObject,
      },
      {
        id: 'visible',
        label: label(allHidden ? 'show' : 'hide'),
        icon: allHidden ? Eye : EyeOff,
        shortcut: ['mod', 'shift', 'H'],
        run: () => commands.toggleHidden(keys),
        hidden: isObject,
      },
      { id: 'rename', label: label('rename'), icon: PencilLine, run: () => onRename(key), hidden: isObject },
    ],
    [
      {
        id: 'copy',
        label: label('copy'),
        icon: Copy,
        shortcut: ['mod', 'C'],
        run: () => commands.copy(key),
        hidden: isObject || !commands.canCopy(key),
      },
      {
        id: 'paste',
        label: label('paste'),
        icon: ClipboardPaste,
        shortcut: ['mod', 'V'],
        run: () => commands.paste(keys),
        hidden: !commands.canPaste(keys),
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
        id: 'delete',
        label: label('deleteObject'),
        icon: Trash2,
        shortcut: ['⌫'],
        run: () => commands.removeObject(key),
        hidden: !isObject,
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
            {items.map(({ id, label: text, icon: Icon, shortcut, run, destructive }) => (
              <DropdownMenuItem
                key={id}
                onSelect={() => {
                  run()
                  onClose()
                }}
                className={cn(
                  'h-8 gap-2 px-2.5 [&_svg]:size-3.5',
                  destructive && 'text-destructive focus:bg-destructive/10 focus:text-destructive',
                )}
              >
                <Icon size={14} className={destructive ? 'text-destructive' : 'text-muted-foreground'} />
                <span className="flex-1">{text}</span>
                {shortcut && (
                  <DropdownMenuShortcut className="tracking-normal">{formatShortcut(shortcut)}</DropdownMenuShortcut>
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
