import {
  ArrowDown,
  ArrowUp,
  BringToFront,
  Copy,
  CopyPlus,
  Eye,
  EyeOff,
  Group,
  Link2,
  Lock,
  LockOpen,
  MoreHorizontal,
  Paintbrush,
  ClipboardPaste,
  SendToBack,
  Trash2,
  Ungroup,
} from 'lucide-react'
import { createElement, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/common/components/ui/button'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { ComponentSymbolIcon, VariableHexagonIcon } from './FigmaInspectorIcons'
import { SaveSymbolDialog } from '../SaveSymbolDialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { useDesignerCommands } from '../../hooks/useDesignerCommands'
import { useDesignerActions, useDesignerStore, useDesignerStoreApi } from '../../stores/designer.store'
import { groupChanges, ungroupChanges } from '../../utils/widget-arrange.utils'
import { copiedStyle, copyStyle, useHasCopiedStyle } from '../../utils/style-clipboard.utils'
import { isPlaceholderWidgetName, widgetTypeIcon, widgetTypeLabel } from '../../utils/widget-display.utils'
import type { WidgetConfig } from '@/features/widgets/types'
import { cn } from '@/utils/cn'
import { WIDGET_INSPECTOR_HEADER_CLASS } from './WidgetInspectorStyle'
import { WidgetBoundTagsBar } from './WidgetBoundTagsBar'

/**
 * Identity row on top of the right sidebar: what is selected, with its quick
 * toggles (show/hide, lock) and a menu of the less frequent commands.
 * Single widget: the name is edited in place. Nothing selected: the screen.
 */
export function InspectorSelectionHeader({
  onSwitchTab,
}: {
  onSwitchTab?: (tab: 'design' | 'operation' | 'layers') => void
} = {}) {
  const { t } = useTranslation()
  const { screenName, selectedIds, widget, projectId } = useDesignerStore(
    useShallow((state) => ({
      screenName: state.screen?.name,
      selectedIds: state.selectedIds,
      projectId: state.screen?.projectId,
      widget:
        state.selectedIds.length === 1 ? state.widgets.find((item) => item.id === state.selectedIds[0]) : undefined,
    })),
  )
  const actions = useDesignerActions()
  const [saveSymbolOpen, setSaveSymbolOpen] = useState(false)
  const count = selectedIds.length

  if (count === 0) {
    return (
      <HeaderFrame>
        <SimpleTooltip content={screenName}>
          <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
            {screenName || t('designer.properties.screen')}
          </h2>
        </SimpleTooltip>
      </HeaderFrame>
    )
  }

  if (!widget) {
    return (
      <HeaderFrame>
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
          {t('designer.tools.selectedCount', { count })}
        </h2>
        <SelectionMenu />
      </HeaderFrame>
    )
  }

  const type = widget.type.toUpperCase()
  const typeLabel = widgetTypeLabel(t, type)
  const visible = widget.visible !== false
  const locked = widget.locked === true
  const ownName = isPlaceholderWidgetName(widget.name, type) ? '' : (widget.name ?? '')

  return (
    <>
      <HeaderFrame>
        <SimpleTooltip content={typeLabel}>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            {createElement(widgetTypeIcon(type), { size: 14, 'aria-hidden': true })}
          </span>
        </SimpleTooltip>
        <div className="flex min-w-0 flex-1 items-center gap-1.5 leading-none">
          <NameField
            // A new widget starts a fresh draft.
            key={widget.id}
            value={ownName}
            placeholder={typeLabel}
            label={t('designer.inspector.header.widgetName')}
            onCommit={(name) => actions.updateWidget(widget.id, { name: name.trim() || undefined })}
          />
          {/* The type is only repeated when the widget has a name of its own. */}
          {ownName && <span className="shrink-0 truncate text-3xs text-muted-foreground">{typeLabel}</span>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {/* Shortcuts to the Data tab (kept for keyboard and assistive technology users). */}
          {type !== 'TAG_TABLE' && type !== 'DATA_TABLE' && (
            <>
              <Button
                type="button"
                variant="ghost"
                aria-label={t('designer.properties.binding')}
                onClick={() => onSwitchTab?.('operation')}
                className="sr-only"
              >
                <Link2 size={15} />
              </Button>
              <Button
                type="button"
                variant="ghost"
                aria-label={t('designer.properties.browseTags')}
                onClick={() => onSwitchTab?.('operation')}
                className="sr-only"
              >
                <VariableHexagonIcon />
              </Button>
            </>
          )}
          <PasteStyleButton onPaste={(style) => actions.updateWidgetConfig(widget.id, style)} />
          <HeaderIconButton
            label={visible ? t('designer.layers.hideWidget') : t('designer.layers.showWidget')}
            active={!visible}
            onClick={() => actions.updateWidget(widget.id, { visible: !visible })}
          >
            {visible ? <Eye size={14} /> : <EyeOff size={14} />}
          </HeaderIconButton>
          <HeaderIconButton
            label={locked ? t('designer.layers.unlockWidget') : t('designer.layers.lockWidget')}
            active={locked}
            onClick={() => actions.updateWidget(widget.id, { locked: !locked })}
          >
            {locked ? <Lock size={14} /> : <LockOpen size={14} />}
          </HeaderIconButton>
          <SelectionMenu
            onSaveSymbol={() => setSaveSymbolOpen(true)}
            extraItems={
              <>
                <DropdownMenuItem onSelect={() => copyStyle(widget.config)}>
                  <Paintbrush /> {t('designer.inspector.fields.copyStyle')}
                </DropdownMenuItem>
                <PasteStyleMenuItem onPaste={(style) => actions.updateWidgetConfig(widget.id, style)} />
                <DropdownMenuSeparator />
              </>
            }
          />
        </div>
      </HeaderFrame>
      <WidgetBoundTagsBar widget={widget} projectId={projectId} onShowAll={() => onSwitchTab?.('operation')} />
      <SaveSymbolDialog open={saveSymbolOpen} onOpenChange={setSaveSymbolOpen} projectId={projectId} />
    </>
  )
}

/**
 * Small icon button of the header. With `active` it is a toggle that marks a
 * non-default state (hidden, locked); without it, a plain action.
 */
function HeaderIconButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <SimpleTooltip content={label}>
      {active === undefined ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          onClick={onClick}
          className="h-7 w-7 rounded-full bg-muted text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          {children}
        </Button>
      ) : (
        <Toggle
          size="xs"
          aria-label={label}
          pressed={active}
          onPressedChange={onClick}
          className="h-7 w-7 min-w-7 rounded-full bg-muted p-0 text-muted-foreground hover:bg-accent hover:text-foreground data-[state=on]:bg-primary/10 data-[state=on]:text-primary data-[state=on]:hover:bg-primary/15"
        >
          {children}
        </Toggle>
      )}
    </SimpleTooltip>
  )
}

/** Shown once a style was copied: one click pastes it onto the selected widget. */
function PasteStyleButton({ onPaste }: { onPaste: (style: WidgetConfig) => void }) {
  const { t } = useTranslation()
  const hasCopied = useHasCopiedStyle()
  if (!hasCopied) return null
  return (
    <HeaderIconButton
      label={t('designer.inspector.fields.pasteStyle')}
      onClick={() => {
        const style = copiedStyle()
        if (style) onPaste(style)
      }}
    >
      <ClipboardPaste size={14} />
    </HeaderIconButton>
  )
}

function PasteStyleMenuItem({ onPaste }: { onPaste: (style: WidgetConfig) => void }) {
  const { t } = useTranslation()
  const hasCopied = useHasCopiedStyle()
  return (
    <DropdownMenuItem
      disabled={!hasCopied}
      onSelect={() => {
        const style = copiedStyle()
        if (style) onPaste(style)
      }}
    >
      <ClipboardPaste /> {t('designer.inspector.fields.pasteStyle')}
    </DropdownMenuItem>
  )
}

function HeaderFrame({ children }: { children: ReactNode }) {
  return (
    <div
      className={cn(
        WIDGET_INSPECTOR_HEADER_CLASS,
        'flex min-h-12 shrink-0 items-center justify-between gap-1.5 border-b border-border bg-card px-3',
      )}
    >
      {children}
    </div>
  )
}

function NameField({
  value,
  placeholder,
  label,
  onCommit,
}: {
  value: string
  placeholder: string
  label: string
  onCommit: (value: string) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const isDefault = !value
  const display = draft !== null ? draft : value || placeholder

  const commit = () => {
    if (draft !== null) {
      const trimmed = draft.trim()
      if (trimmed === placeholder || trimmed === '') {
        onCommit('')
      } else if (trimmed !== value) {
        onCommit(trimmed)
      }
    }
    setDraft(null)
  }

  return (
    <input
      aria-label={label}
      value={display}
      placeholder={placeholder}
      onFocus={(event) => {
        if (isDefault) event.target.select()
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
        if (event.key === 'Escape') {
          setDraft(null)
          // Blur after the draft is dropped, so nothing is committed.
          requestAnimationFrame(() => (event.target as HTMLInputElement).blur())
        }
      }}
      className="h-7 min-w-0 flex-1 truncate rounded-md border border-transparent bg-transparent px-1 -ml-1 text-sm! font-semibold! text-foreground outline-none transition-colors placeholder:text-foreground placeholder:font-semibold! hover:border-border focus:border-primary focus:bg-field"
    />
  )
}

/** "⋯" menu with the commands of the current selection. */
function SelectionMenu({ onSaveSymbol, extraItems }: { onSaveSymbol?: () => void; extraItems?: ReactNode } = {}) {
  const { t } = useTranslation()
  const commands = useDesignerCommands()
  return (
    <DropdownMenu modal={false}>
      <SimpleTooltip content={t('designer.inspector.header.more')}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('designer.inspector.header.more')}
            className="h-7 w-7 rounded-full bg-muted text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <MoreHorizontal size={15} />
          </Button>
        </DropdownMenuTrigger>
      </SimpleTooltip>
      <DropdownMenuContent align="end" className="w-52">
        {extraItems}
        <SelectionMenuItems commands={commands} onSaveSymbol={onSaveSymbol} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Items shared by the header menu and the layer row menu; availability is read when the menu opens. */
export function SelectionMenuItems({
  commands,
  onRename,
  onSaveSymbol,
}: {
  commands: ReturnType<typeof useDesignerCommands>
  onRename?: () => void
  onSaveSymbol?: () => void
}) {
  const { t } = useTranslation()
  const store = useDesignerStoreApi()
  const { widgets, selectedIds, screen } = store.getState()
  const canGroup = Boolean(screen && selectedIds.length > 0 && groupChanges(widgets, selectedIds, screen.id, ''))
  const canUngroup = Boolean(ungroupChanges(widgets, selectedIds))
  const selected = widgets.filter((widget) => selectedIds.includes(widget.id))
  const allVisible = selected.every((widget) => widget.visible !== false)
  const allLocked = selected.length > 0 && selected.every((widget) => widget.locked)
  return (
    <>
      {onRename && <DropdownMenuItem onSelect={onRename}>{t('designer.inspector.header.rename')}</DropdownMenuItem>}
      {onSaveSymbol && (
        <DropdownMenuItem onSelect={onSaveSymbol}>
          <ComponentSymbolIcon /> {t('designer.symbols.saveTitle')}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onSelect={commands.duplicate}>
        <CopyPlus /> {t('designer.canvas.duplicate')}
        <DropdownMenuShortcut>⌘D</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => commands.copy()}>
        <Copy /> {t('designer.tools.copy')}
        <DropdownMenuShortcut>⌘C</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem disabled={!canGroup} onSelect={commands.group}>
        <Group /> {t('designer.tools.group')}
        <DropdownMenuShortcut>⌘G</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem disabled={!canUngroup} onSelect={commands.ungroup}>
        <Ungroup /> {t('designer.tools.ungroup')}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => commands.arrange('front')}>
        <BringToFront /> {t('designer.canvas.bringToFront')}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => commands.arrange('forward')}>
        <ArrowUp /> {t('designer.tools.bringForward')}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => commands.arrange('backward')}>
        <ArrowDown /> {t('designer.tools.sendBackward')}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => commands.arrange('back')}>
        <SendToBack /> {t('designer.canvas.sendToBack')}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={commands.toggleVisible}>
        {allVisible ? <EyeOff /> : <Eye />} {allVisible ? t('designer.canvas.hide') : t('designer.canvas.show')}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={commands.toggleLock}>
        {allLocked ? <LockOpen /> : <Lock />} {allLocked ? t('designer.canvas.unlock') : t('designer.canvas.lock')}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        disabled={selected.every((widget) => widget.locked)}
        onSelect={commands.deleteSelection}
        className="text-destructive focus:bg-destructive/10 focus:text-destructive"
      >
        <Trash2 /> {t('designer.properties.deleteWidget')}
        <DropdownMenuShortcut>⌫</DropdownMenuShortcut>
      </DropdownMenuItem>
    </>
  )
}
