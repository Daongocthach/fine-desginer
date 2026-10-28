import { useTranslation } from 'react-i18next'
import { Check, Hand, Keyboard, Languages, MousePointer2, Redo2, Undo2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { cn } from '@/utils/cn'
import type { ProjectLanguage } from '@/features/projects/types'
import type { CanvasTool } from '../hooks/useCanvasKeyboard'
import { formatShortcut } from '../utils/shortcut.utils'

interface CanvasToolbarProps {
  tool: CanvasTool
  onToolChange: (tool: CanvasTool) => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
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
  onShowShortcuts,
  locale,
  projectLanguages,
  localeSwitchPending,
  onLocaleChange,
}: CanvasToolbarProps) {
  const { t } = useTranslation()
  return (
    <div
      className="absolute bottom-12 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-border bg-background/95 p-1.5 shadow-lg"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <Button
        type="button"
        size="icon"
        variant={tool === 'pointer' ? 'default' : 'ghost'}
        className="h-8 w-8"
        aria-label={t('designer.canvas.pointerTool')}
        title={t('designer.canvas.pointerToolTitle')}
        onClick={() => onToolChange('pointer')}
      >
        <MousePointer2 size={15} />
      </Button>
      <Button
        type="button"
        size="icon"
        variant={tool === 'hand' ? 'default' : 'ghost'}
        className="h-8 w-8"
        aria-label={t('designer.canvas.handTool')}
        title={t('designer.canvas.handToolTitle')}
        onClick={() => onToolChange('hand')}
      >
        <Hand size={15} />
      </Button>
      <div className="mx-0.5 w-px self-stretch bg-border" aria-hidden="true" />
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-8 w-8"
        onClick={onUndo}
        disabled={!canUndo}
        aria-label={t('designerHeader.undo')}
        title={`${t('designerHeader.undo')} (${formatShortcut(['mod', 'Z'])})`}
      >
        <Undo2 size={15} />
      </Button>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-8 w-8"
        onClick={onRedo}
        disabled={!canRedo}
        aria-label={t('designerHeader.redo')}
        title={`${t('designerHeader.redo')} (${formatShortcut(['mod', 'shift', 'Z'])})`}
      >
        <Redo2 size={15} />
      </Button>
      {onShowShortcuts && (
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          onClick={onShowShortcuts}
          aria-label={t('designer.shortcuts.title')}
          title={`${t('designer.shortcuts.title')} (?)`}
        >
          <Keyboard size={15} />
        </Button>
      )}

      {locale && projectLanguages && projectLanguages.length > 0 && (
        <>
          <div className="mx-0.5 w-px self-stretch bg-border" aria-hidden="true" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                disabled={localeSwitchPending}
                title={t('designer.canvas.designLanguageTitle', {
                  language: projectLanguages.find((l) => l.locale === locale)?.displayName ?? locale,
                })}
                aria-label={t('designer.canvas.changeDesignLanguage')}
              >
                <Languages size={15} />
              </Button>
            </DropdownMenuTrigger>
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
