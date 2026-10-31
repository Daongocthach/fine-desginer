import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowDown,
  ArrowUp,
  Boxes,
  BringToFront,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Eye,
  EyeOff,
  Group,
  LayoutGrid,
  Link2,
  Lock,
  Scissors,
  SendToBack,
  Trash2,
  Ungroup,
  Unlock,
} from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { cn } from '@/utils/cn'
import { hasClipboardWidgets, type DesignerCommands } from '../hooks/useDesignerCommands'
import { useDesignerStore } from '../stores/designer.store'
import { formatShortcut, type ShortcutToken } from '../utils/shortcut.utils'

export interface CanvasContextMenuProps {
  x: number
  y: number
  commands: DesignerCommands
  onClose: () => void
  onBulkBinding?: () => void
  onRepeatForTags?: () => void
  onSaveComponent?: () => void
  /** Sections shown first, e.g. the actions of a right-clicked table cell. */
  leadingSections?: readonly (readonly CanvasMenuItem[])[]
}

export interface CanvasMenuItem {
  key: string
  label: string
  icon: ComponentType<{ size?: number; className?: string }>
  shortcut?: ShortcutToken[]
  run: () => void
  destructive?: boolean
  hidden?: boolean
  disabled?: boolean
}

type MenuItem = CanvasMenuItem

/** Right-click menu of the canvas; every command acts on the whole selection. */
export function CanvasContextMenu({
  x,
  y,
  commands,
  onClose,
  onBulkBinding,
  onRepeatForTags,
  onSaveComponent,
  leadingSections = [],
}: CanvasContextMenuProps) {
  const { t } = useTranslation()
  const selection = useDesignerStore(
    useShallow((state) => {
      const selected = state.widgets.filter((widget) => state.selectedIds.includes(widget.id))
      return {
        count: selected.length,
        hasGroup: selected.some((widget) => widget.type.toUpperCase() === 'GROUP'),
        allLocked: selected.length > 0 && selected.every((widget) => widget.locked),
        allHidden: selected.length > 0 && selected.every((widget) => widget.visible === false),
      }
    }),
  )
  const none = selection.count === 0
  const sections: (readonly MenuItem[])[] = [
    ...leadingSections,
    [
      {
        key: 'cut',
        label: t('designer.tools.cut'),
        icon: Scissors,
        shortcut: ['mod', 'X'],
        run: commands.cut,
        hidden: none,
      },
      {
        key: 'copy',
        label: t('designer.tools.copy'),
        icon: Copy,
        shortcut: ['mod', 'C'],
        run: commands.copy,
        hidden: none,
      },
      {
        key: 'paste',
        label: t('designer.tools.paste'),
        icon: ClipboardPaste,
        shortcut: ['mod', 'V'],
        // Pastes at the point the menu was opened at, even though the pointer has since moved onto the menu.
        run: () => commands.paste(undefined, { clientX: x, clientY: y }),
        hidden: !hasClipboardWidgets(),
      },
      {
        key: 'duplicate',
        label: t('designer.canvas.duplicate'),
        icon: CopyPlus,
        shortcut: ['mod', 'D'],
        run: commands.duplicate,
        hidden: none,
      },
    ],
    [
      {
        key: 'forward',
        label: t('designer.tools.bringForward'),
        icon: ArrowUp,
        shortcut: ['mod', ']'],
        run: () => commands.arrange('forward'),
        hidden: none,
      },
      {
        key: 'backward',
        label: t('designer.tools.sendBackward'),
        icon: ArrowDown,
        shortcut: ['mod', '['],
        run: () => commands.arrange('backward'),
        hidden: none,
      },
      {
        key: 'front',
        label: t('designer.canvas.bringToFront'),
        icon: BringToFront,
        shortcut: ['mod', 'shift', ']'],
        run: () => commands.arrange('front'),
        hidden: none,
      },
      {
        key: 'back',
        label: t('designer.canvas.sendToBack'),
        icon: SendToBack,
        shortcut: ['mod', 'shift', '['],
        run: () => commands.arrange('back'),
        hidden: none,
      },
    ],
    [
      {
        key: 'group',
        label: t('designer.tools.group'),
        icon: Group,
        shortcut: ['mod', 'G'],
        run: commands.group,
        hidden: selection.count < 2,
      },
      {
        key: 'ungroup',
        label: t('designer.tools.ungroup'),
        icon: Ungroup,
        shortcut: ['mod', 'shift', 'G'],
        run: commands.ungroup,
        hidden: !selection.hasGroup,
      },
      {
        key: 'lock',
        label: selection.allLocked ? t('designer.canvas.unlock') : t('designer.canvas.lock'),
        icon: selection.allLocked ? Unlock : Lock,
        shortcut: ['mod', 'shift', 'L'],
        run: commands.toggleLock,
        hidden: none,
      },
      {
        key: 'visible',
        label: selection.allHidden ? t('designer.canvas.show') : t('designer.canvas.hide'),
        icon: selection.allHidden ? Eye : EyeOff,
        shortcut: ['mod', 'shift', 'H'],
        run: commands.toggleVisible,
        hidden: none,
      },
    ],
    [
      {
        key: 'bulk-binding',
        label: t('designer.bulkBinding.open'),
        icon: Link2,
        run: () => onBulkBinding?.(),
        hidden: none || !onBulkBinding,
      },
      {
        key: 'repeat',
        label: t('designer.tagArray.open'),
        icon: LayoutGrid,
        run: () => onRepeatForTags?.(),
        hidden: none || !onRepeatForTags,
      },
      {
        key: 'symbol',
        label: t('designer.symbols.save'),
        icon: Boxes,
        run: () => onSaveComponent?.(),
        hidden: none || !onSaveComponent,
      },
    ],
    [
      {
        key: 'delete',
        label: t('designer.canvas.delete'),
        icon: Trash2,
        shortcut: ['⌫'],
        run: commands.deleteSelection,
        destructive: true,
        hidden: none,
      },
    ],
  ]
  const visible = sections.map((items) => items.filter((item) => !item.hidden)).filter((items) => items.length > 0)
  if (visible.length === 0) return null
  return (
    <DropdownMenu open modal={false} onOpenChange={(open) => !open && onClose()}>
      {/* Zero-size anchor at the pointer; the menu opens from it and flips/shifts to stay on screen. */}
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden="true"
          tabIndex={-1}
          className="pointer-events-none fixed size-0"
          style={{ left: x, top: y }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        aria-label={t('designer.canvas.widgetActions')}
        side="bottom"
        align="start"
        sideOffset={0}
        collisionPadding={4}
        // The canvas closes the menu on any window pointerdown and handles its own keys.
        onPointerDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        onContextMenu={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        className="z-[100] w-56 p-1 shadow-2xl"
      >
        {visible.map((items, index) => (
          <DropdownMenuGroup key={items[0].key}>
            {index > 0 && <DropdownMenuSeparator className="mx-0" />}
            {items.map(({ key, label, icon: Icon, shortcut, run, destructive, disabled }) => (
              <DropdownMenuItem
                key={key}
                disabled={disabled}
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
                <span className="flex-1">{label}</span>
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
