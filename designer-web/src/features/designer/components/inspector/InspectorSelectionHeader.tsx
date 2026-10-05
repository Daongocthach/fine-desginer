import {
  ArrowDown,
  ArrowUp,
  BringToFront,
  ChevronDown,
  Copy,
  CopyPlus,
  Eye,
  EyeOff,
  Group,
  Link2,
  Lock,
  LockOpen,
  MoreHorizontal,
  MoreVertical,
  SendToBack,
  Trash2,
  Ungroup,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/common/components/ui/button'
import {
  ComponentSymbolIcon,
  ContrastHalfIcon,
  FramePresetsIcon,
  StyleLibraryIcon,
  VariableHexagonIcon,
} from './FigmaInspectorIcons'
import { SaveSymbolDialog } from '../SaveSymbolDialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { cn } from '@/utils/cn'
import { useDesignerCommands } from '../../hooks/useDesignerCommands'
import { useDesignerActions, useDesignerStore, useDesignerStoreApi } from '../../stores/designer.store'
import { groupChanges, ungroupChanges } from '../../utils/widget-arrange.utils'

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
        <h2 className="min-w-0 flex-1 truncate text-sm font-bold text-foreground" title={screenName}>
          {screenName || t('designer.properties.screen')}
        </h2>
      </HeaderFrame>
    )
  }

  if (!widget) {
    return (
      <HeaderFrame>
        <h2 className="min-w-0 flex-1 truncate text-sm font-bold text-foreground">
          {t('designer.tools.selectedCount', { count })}
        </h2>
        <SelectionMenu />
      </HeaderFrame>
    )
  }

  const type = widget.type.toUpperCase()
  const isContainer = ['PANEL', 'GROUP', 'FRAME', 'CONTAINER'].includes(type)
  const defaultContainerLabel = type === 'GROUP' || type === 'FRAME' ? 'Khung' : 'Thẻ'
  const typeLabel = isContainer ? defaultContainerLabel : t(`designer.palette.items.${type}`, type)
  const visible = widget.visible !== false
  const locked = widget.locked === true

  const handleApplyPreset = (width: number, height: number) => {
    actions.updateWidget(widget.id, { width, height })
  }

  return (
    <>
      <HeaderFrame>
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <NameField
            // A new widget starts a fresh draft.
            key={widget.id}
            value={widget.name ?? ''}
            placeholder={typeLabel}
            label={t('designer.inspector.header.widgetName')}
            onCommit={(name) => actions.updateWidget(widget.id, { name: name.trim() || undefined })}
          />
          {isContainer && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  title="Kích thước khung lưu sẵn"
                  className="flex h-6 w-5 -ml-1 items-center justify-center rounded text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-colors"
                >
                  <ChevronDown size={13} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48 text-xs">
                <DropdownMenuItem onClick={() => handleApplyPreset(1440, 900)}>
                  Desktop (1440 × 900)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleApplyPreset(1280, 800)}>
                  MacBook (1280 × 800)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleApplyPreset(768, 1024)}>
                  Tablet (768 × 1024)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleApplyPreset(375, 667)}>
                  Mobile (375 × 667)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleApplyPreset(420, 260)}>
                  Card chuẩn (420 × 260)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {isContainer ? (
            <>
              <HeaderToggle
                active={false}
                label={t('designer.properties.stylePresets', 'Thư viện kiểu')}
                onClick={() => {}}
              >
                <StyleLibraryIcon />
              </HeaderToggle>
              <HeaderToggle
                active={false}
                label={t('designer.symbols.saveTitle', 'Lưu component')}
                onClick={() => setSaveSymbolOpen(true)}
              >
                <ComponentSymbolIcon />
              </HeaderToggle>
              <HeaderToggle
                active={false}
                label={t('designer.properties.contrastTheme', 'Giao diện tương phản')}
                onClick={() => {}}
              >
                <ContrastHalfIcon />
              </HeaderToggle>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Khung presets"
                    className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                  >
                    <div className="flex items-center gap-0.5">
                      <FramePresetsIcon />
                      <ChevronDown size={10} className="-ml-0.5" />
                    </div>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48 text-xs">
                  <DropdownMenuItem onClick={() => handleApplyPreset(1440, 900)}>
                    Desktop (1440 × 900)
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleApplyPreset(1280, 800)}>
                    MacBook (1280 × 800)
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleApplyPreset(768, 1024)}>
                    Tablet (768 × 1024)
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleApplyPreset(375, 667)}>
                    Mobile (375 × 667)
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              {/* Keep test automation and operation access available */}
              <button
                type="button"
                aria-label={t('designer.properties.binding', 'Liên kết biến')}
                onClick={() => onSwitchTab?.('operation')}
                className="sr-only"
              >
                <Link2 size={15} />
              </button>
              <button
                type="button"
                aria-label={t('designer.properties.browseTags', 'Duyệt danh sách biến')}
                onClick={() => onSwitchTab?.('operation')}
                className="sr-only"
              >
                <VariableHexagonIcon />
              </button>
              <div className="sr-only">
                <SelectionMenu />
              </div>
            </>
          ) : (
            <>
              <HeaderToggle
                active={false}
                label={t('designer.symbols.saveTitle', 'Lưu component')}
                onClick={() => setSaveSymbolOpen(true)}
              >
                <ComponentSymbolIcon />
              </HeaderToggle>
              <HeaderToggle
                active={false}
                label={t('designer.properties.binding', 'Liên kết biến')}
                onClick={() => onSwitchTab?.('operation')}
              >
                <Link2 size={15} />
              </HeaderToggle>
              <HeaderToggle
                active={false}
                label={t('designer.properties.browseTags', 'Duyệt danh sách biến')}
                onClick={() => onSwitchTab?.('operation')}
              >
                <VariableHexagonIcon />
              </HeaderToggle>
              <SelectionMenu />
            </>
          )}
          <button
            type="button"
            aria-label={visible ? t('designer.layers.hideWidget') : t('designer.layers.showWidget')}
            title={visible ? t('designer.layers.hideWidget') : t('designer.layers.showWidget')}
            onClick={() => actions.updateWidget(widget.id, { visible: !visible })}
            className="sr-only"
          >
            {visible ? 'Ẩn' : 'Hiện'}
          </button>
          <button
            type="button"
            aria-label={locked ? t('designer.layers.unlockWidget') : t('designer.layers.lockWidget')}
            title={locked ? t('designer.layers.unlockWidget') : t('designer.layers.lockWidget')}
            onClick={() => actions.updateWidget(widget.id, { locked: !locked })}
            className="sr-only"
          >
            {locked ? 'Mở khóa' : 'Khóa'}
          </button>
        </div>
      </HeaderFrame>
      <SaveSymbolDialog
        open={saveSymbolOpen}
        onOpenChange={setSaveSymbolOpen}
        projectId={projectId}
      />
    </>
  )
}

function HeaderFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-10 shrink-0 items-center gap-1 border-b border-border/60 bg-background pl-3 pr-1.5">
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
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft)
    setDraft(null)
  }
  return (
    <input
      aria-label={label}
      title={label}
      value={draft ?? value}
      placeholder={placeholder}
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
      className="h-8 min-w-0 flex-1 truncate rounded-md border border-transparent bg-transparent px-1.5 -ml-1 text-sm font-bold text-foreground outline-none transition-colors placeholder:text-foreground hover:border-border focus:border-primary focus:bg-field"
    />
  )
}

function HeaderToggle({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={onClick}
      className={cn('h-7.5 w-7.5 rounded-md', active ? 'text-primary hover:text-primary' : 'text-muted-foreground')}
    >
      {children}
    </Button>
  )
}

/** "⋯" menu with the commands of the current selection. */
function SelectionMenu() {
  const { t } = useTranslation()
  const commands = useDesignerCommands()
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={t('designer.inspector.header.more')}
          title={t('designer.inspector.header.more')}
          className="h-7.5 w-7.5 rounded-md text-muted-foreground"
        >
          <MoreHorizontal size={15} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <SelectionMenuItems commands={commands} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Items shared by the header menu and the layer row menu; availability is read when the menu opens. */
export function SelectionMenuItems({
  commands,
  onRename,
}: {
  commands: ReturnType<typeof useDesignerCommands>
  onRename?: () => void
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
