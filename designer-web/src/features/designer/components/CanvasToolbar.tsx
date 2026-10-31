import { useTranslation } from 'react-i18next'
import { Check, CopyPlus, Hand, Keyboard, Languages, MousePointer2, Redo2, Scan, Trash2, Undo2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Separator } from '@/common/components/ui/separator'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import type { ProjectLanguage } from '@/features/projects/types'
import type { CanvasTool } from '../hooks/useCanvasKeyboard'
import type { DesignerCommands } from '../hooks/useDesignerCommands'
import { formatShortcut } from '../utils/shortcut.utils'

interface CanvasToolbarProps {
  tool: CanvasTool
  onToolChange: (tool: CanvasTool) => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onFitToWindow: () => void
  hasScreen: boolean
  commands?: DesignerCommands
  selectionCount: number
  onShowShortcuts?: () => void
  locale?: string
  projectLanguages?: ProjectLanguage[]
  localeSwitchPending: boolean
  onLocaleChange?: (locale: string) => void
}

/** Floating tool bar over the canvas: pointer/hand tool, undo/redo, shortcuts and the design language. */
export function CanvasToolbar({
  tool,
  onToolChange,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onFitToWindow,
  hasScreen,
  commands,
  selectionCount,
  onShowShortcuts,
  locale,
  projectLanguages,
  localeSwitchPending,
  onLocaleChange,
}: CanvasToolbarProps) {
  const { t } = useTranslation()
  return (
    <div
      className="absolute bottom-19 left-1/2 z-40 flex h-14 -translate-x-1/2 items-center gap-1.5 rounded-xl border border-border bg-card px-2 shadow-md"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <SimpleTooltip content={t('designer.canvas.pointerToolTitle')}>
        <Button
          type="button"
          size="icon-lg"
          variant={tool === 'pointer' ? 'default' : 'ghost'}
          aria-label={t('designer.canvas.pointerTool')}
          onClick={() => onToolChange('pointer')}
        >
          <MousePointer2 size={18} />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content={t('designer.canvas.handToolTitle')}>
        <Button
          type="button"
          size="icon-lg"
          variant={tool === 'hand' ? 'default' : 'ghost'}
          aria-label={t('designer.canvas.handTool')}
          onClick={() => onToolChange('hand')}
        >
          <Hand size={18} />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip content={`${t('designer.canvas.fitToWindow')} (${formatShortcut(['shift', '1'])})`}>
        <span className="inline-flex">
          <Button
            type="button"
            size="icon-lg"
            variant="ghost"
            onClick={onFitToWindow}
            disabled={!hasScreen}
            aria-label={t('designer.canvas.fitToWindow')}
          >
            <Scan size={18} />
          </Button>
        </span>
      </SimpleTooltip>
      <Separator orientation="vertical" className="mx-1 h-6" />
      <SimpleTooltip content={`${t('designerHeader.undo')} (${formatShortcut(['mod', 'Z'])})`}>
        <span className="inline-flex">
          <Button
            type="button"
            size="icon-lg"
            variant="ghost"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label={t('designerHeader.undo')}
          >
            <Undo2 size={18} />
          </Button>
        </span>
      </SimpleTooltip>
      <SimpleTooltip content={`${t('designerHeader.redo')} (${formatShortcut(['mod', 'shift', 'Z'])})`}>
        <span className="inline-flex">
          <Button
            type="button"
            size="icon-lg"
            variant="ghost"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label={t('designerHeader.redo')}
          >
            <Redo2 size={18} />
          </Button>
        </span>
      </SimpleTooltip>
      {commands && (
        <>
          <Separator orientation="vertical" className="mx-1 h-6" />
          <SimpleTooltip content={`${t('designer.canvas.duplicate')} (${formatShortcut(['mod', 'D'])})`}>
            <span className="inline-flex">
              <Button
                type="button"
                size="icon-lg"
                variant="ghost"
                onClick={commands.duplicate}
                disabled={selectionCount === 0}
                aria-label={t('designer.canvas.duplicate')}
              >
                <CopyPlus size={18} />
              </Button>
            </span>
          </SimpleTooltip>
          <SimpleTooltip content={`${t('designer.canvas.delete')} (⌫)`}>
            <span className="inline-flex">
              <Button
                type="button"
                size="icon-lg"
                variant="ghost"
                onClick={commands.deleteSelection}
                disabled={selectionCount === 0}
                aria-label={t('designer.canvas.delete')}
              >
                <Trash2 size={18} />
              </Button>
            </span>
          </SimpleTooltip>
        </>
      )}
      {onShowShortcuts && (
        <SimpleTooltip content={`${t('designer.shortcuts.title')} (?)`}>
          <Button
            type="button"
            size="icon-lg"
            variant="ghost"
            onClick={onShowShortcuts}
            aria-label={t('designer.shortcuts.title')}
          >
            <Keyboard size={18} />
          </Button>
        </SimpleTooltip>
      )}

      {locale && projectLanguages && projectLanguages.length > 0 && (
        <>
          <Separator orientation="vertical" className="mx-1 h-6" />
          <DropdownMenu>
            <SimpleTooltip
              content={t('designer.canvas.designLanguageTitle', {
                language: projectLanguages.find((l) => l.locale === locale)?.displayName ?? locale,
              })}
            >
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="icon-lg"
                  variant="ghost"
                  disabled={localeSwitchPending}
                  aria-label={t('designer.canvas.changeDesignLanguage')}
                >
                  <Languages size={18} />
                </Button>
              </DropdownMenuTrigger>
            </SimpleTooltip>
            <DropdownMenuContent align="center" side="top" className="min-w-[170px] p-1 shadow-lg">
              <DropdownMenuLabel className="px-2 py-1 text-3xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t('designer.canvas.designLanguage')}
              </DropdownMenuLabel>
              {projectLanguages.map((language) => {
                const isSelected = language.locale === locale
                return (
                  <DropdownMenuItem
                    key={language.locale}
                    onClick={() => onLocaleChange?.(language.locale)}
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs',
                      isSelected && 'bg-primary/10 font-medium text-primary',
                    )}
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="truncate">{language.displayName}</span>
                      {language.isDefault && (
                        <span className="text-3xs text-muted-foreground">
                          ({t('designer.properties.defaultLanguage')})
                        </span>
                      )}
                    </div>
                    {isSelected && <Check size={13} className="shrink-0 text-primary" />}
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
    </div>
  )
}
