import { useDeferredValue, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Code2, LibraryBig, Search, X } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { ColorInput } from '@/common/components/ui/color-input'
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Textarea } from '@/common/components/ui/textarea'
import {
  SVG_ICON_CATEGORIES,
  SVG_ICON_PRESETS,
  svgIconPreset,
  type SvgIconCategory,
} from '@/features/widgets/constants/svg-icons.constants'
import {
  DEFAULT_SVG_ICON_COLOR,
  SVG_ICON_MAX_LENGTH,
  sanitizeSvgIcon,
  svgIconDataUrl,
} from '@/features/widgets/utils/svg-icon.utils'
import { cn } from '@/utils/cn'

/** An SVG code icon: cleaned code, the preset it came from (if unchanged) and the widget color. */
export interface SvgIconSelection {
  iconSet: 'svg'
  svg: string
  preset?: string
  color: string
}

export interface SvgIconPickerBodyProps {
  onOpenChange: (open: boolean) => void
  onSelect: (selection: SvgIconSelection) => void
  mode: 'insert' | 'replace'
  /** Preset id currently used (marked in the grid). */
  current?: string
  initialColor?: string
  /** Code shown first in the editor (the widget code when replacing). */
  initialSvg?: string
  initialView?: 'library' | 'code'
}

const PRESET_SEARCH = SVG_ICON_PRESETS.map((preset) =>
  `${preset.id} ${preset.title} ${preset.tags.join(' ')}`.toLowerCase(),
)

const DEFAULT_CODE = svgIconPreset('gauge')?.svg ?? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"></svg>'

/**
 * SVG source of the icon picker: a library of built-in SVG code icons
 * (search and categories) and an editor where the user writes or pastes SVG
 * code with a live, cleaned preview.
 */
export function SvgIconPickerBody({
  onOpenChange,
  onSelect,
  mode,
  current,
  initialColor,
  initialSvg,
  initialView = 'library',
}: SvgIconPickerBodyProps) {
  const { t } = useTranslation()
  const [view, setView] = useState(initialView)
  const [color, setColor] = useState(initialColor || DEFAULT_SVG_ICON_COLOR)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<SvgIconCategory | null>(null)
  const [code, setCode] = useState(initialSvg?.trim() ? initialSvg : DEFAULT_CODE)
  const deferredSearch = useDeferredValue(search)

  const filtered = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase()
    return SVG_ICON_PRESETS.filter(
      (preset, index) =>
        (!category || preset.category === category) && (!query || PRESET_SEARCH[index].includes(query)),
    )
  }, [category, deferredSearch])
  const counts = useMemo(
    () =>
      Object.fromEntries(
        SVG_ICON_CATEGORIES.map((key) => [key, SVG_ICON_PRESETS.filter((preset) => preset.category === key).length]),
      ) as Record<SvgIconCategory, number>,
    [],
  )
  const result = useMemo(() => sanitizeSvgIcon(code), [code])

  const select = (selection: Omit<SvgIconSelection, 'iconSet' | 'color'>) => {
    onSelect({ iconSet: 'svg', color, ...selection })
    onOpenChange(false)
  }

  const applyCode = () => {
    if (!result.ok) return
    // Unchanged preset code keeps its preset id (name and selected state in the grid).
    const preset = SVG_ICON_PRESETS.find((item) => item.svg === result.svg)
    select({ svg: result.svg, preset: preset?.id })
  }

  const categoryButton = (key: SvgIconCategory | null, label: string, count: number) => {
    const active = category === key
    return (
      <Button
        key={key ?? '__all'}
        type="button"
        variant="ghost"
        size="sm"
        aria-pressed={active}
        onClick={() => setCategory(active || key === null ? null : key)}
        className={cn(
          'h-7 w-full justify-between rounded-lg px-2.5 text-xs font-normal',
          active
            ? 'bg-primary font-semibold text-primary-foreground hover:bg-primary hover:text-primary-foreground'
            : 'text-foreground/80 hover:bg-muted',
        )}
      >
        <span className="truncate">{label}</span>
        <span
          className={cn('ml-2 font-mono text-[11px]', active ? 'text-primary-foreground/90' : 'text-muted-foreground')}
        >
          {count}
        </span>
      </Button>
    )
  }

  return (
    <DialogContent className="flex h-[88vh] max-h-[820px] w-[min(1140px,calc(100vw-32px))] max-w-none flex-col gap-0 overflow-hidden p-0 sm:rounded-2xl">
      <DialogHeader className="border-b border-border/80 bg-muted/20 px-6 py-4">
        <DialogTitle className="text-base font-semibold text-foreground">
          {t('designer.palette.iconDialog.svgTitle')}
        </DialogTitle>
        <DialogDescription className="mt-0.5 text-xs text-muted-foreground">
          {mode === 'replace'
            ? t('designer.palette.iconDialog.replaceDescription')
            : t('designer.palette.iconDialog.svgDescription')}
        </DialogDescription>
      </DialogHeader>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        <aside className="w-full shrink-0 space-y-4 overflow-y-auto border-b border-border/80 bg-muted/30 p-4 md:w-72 md:border-r md:border-b-0">
          <div className="space-y-3 rounded-2xl border border-border/80 bg-background p-4 shadow-xs">
            <div role="group" aria-label={t('designer.palette.iconDialog.svgView')} className="grid grid-cols-2 gap-1">
              <Button
                type="button"
                variant={view === 'library' ? 'default' : 'outline'}
                size="sm"
                aria-pressed={view === 'library'}
                onClick={() => setView('library')}
              >
                <LibraryBig size={14} aria-hidden="true" />
                {t('designer.palette.iconDialog.svgLibrary')}
              </Button>
              <Button
                type="button"
                variant={view === 'code' ? 'default' : 'outline'}
                size="sm"
                aria-pressed={view === 'code'}
                onClick={() => setView('code')}
              >
                <Code2 size={14} aria-hidden="true" />
                {t('designer.palette.iconDialog.svgCustomCode')}
              </Button>
            </div>
            <ColorInput
              label={t('designer.palette.iconDialog.color')}
              value={color}
              onValueChange={setColor}
              showOpacity={false}
              className="h-8 font-mono text-xs"
              swatchClassName="h-8 w-8 rounded-md"
            />
            <p className="text-xs text-muted-foreground">{t('designer.palette.iconDialog.svgColorHint')}</p>
          </div>

          {view === 'library' && (
            <nav aria-label={t('designer.palette.iconDialog.categories')} className="space-y-1.5">
              <div className="px-1 py-0.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {t('designer.palette.iconDialog.categories')}
              </div>
              <div className="space-y-0.5">
                {categoryButton(null, t('designer.palette.iconDialog.allCategories'), SVG_ICON_PRESETS.length)}
                {SVG_ICON_CATEGORIES.map((key) =>
                  categoryButton(key, t(`designer.palette.iconDialog.svgCategories.${key}`), counts[key]),
                )}
              </div>
            </nav>
          )}
        </aside>

        {view === 'library' ? (
          <main className="flex min-h-0 flex-1 flex-col space-y-3.5 p-5">
            <div className="relative">
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('designer.palette.iconDialog.svgSearchPlaceholder')}
                aria-label={t('designer.palette.iconDialog.svgSearchPlaceholder')}
                startIcon={<Search size={15} className="text-muted-foreground" />}
                autoFocus
                className="h-10 bg-background pr-9 pl-9 text-xs shadow-2xs sm:text-sm"
              />
              {search && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setSearch('')}
                  className="absolute top-1/2 right-2.5 h-6 w-6 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label={t('common.clear')}
                >
                  <X size={13} />
                </Button>
              )}
            </div>
            <p role="status" className="px-1 font-mono text-[11px] text-muted-foreground">
              {t('designer.palette.iconDialog.countInfo', { shown: filtered.length, total: SVG_ICON_PRESETS.length })}
            </p>
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              {filtered.length === 0 ? (
                <p className="p-12 text-center text-xs text-muted-foreground">
                  {t('designer.palette.iconDialog.noResults')}
                </p>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2 p-1">
                  {filtered.map((preset) => (
                    <Button
                      key={preset.id}
                      type="button"
                      variant="ghost"
                      title={preset.title}
                      aria-label={preset.title}
                      aria-pressed={preset.id === current}
                      onClick={() => select({ svg: preset.svg, preset: preset.id })}
                      className={cn(
                        'group h-auto w-full flex-col gap-1 rounded-xl border border-input/60 bg-background/80 p-2 transition-all',
                        'hover:border-primary/60 hover:bg-primary/5 hover:shadow-xs active:scale-95',
                        preset.id === current && 'border-primary bg-primary/10 ring-1 ring-primary',
                      )}
                    >
                      <img src={svgIconDataUrl(preset.svg, color)} alt="" draggable={false} className="size-8" />
                      <span className="w-full truncate text-center text-[10px] font-normal text-muted-foreground">
                        {preset.title}
                      </span>
                    </Button>
                  ))}
                </div>
              )}
            </div>
          </main>
        ) : (
          <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5 lg:flex-row">
            <div className="flex min-h-0 flex-1 flex-col gap-2">
              <Textarea
                label={t('designer.palette.iconDialog.svgCode')}
                hint={t('designer.palette.iconDialog.svgCodeHint', { max: SVG_ICON_MAX_LENGTH })}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                spellCheck={false}
                maxLength={SVG_ICON_MAX_LENGTH}
                containerClassName="flex min-h-0 flex-1 flex-col"
                className="min-h-[280px] flex-1 resize-none font-mono text-xs leading-relaxed"
              />
              {!result.ok && (
                <p role="alert" className="text-xs text-destructive">
                  {t(`designer.palette.iconDialog.svgErrors.${result.error}`, { max: SVG_ICON_MAX_LENGTH })}
                </p>
              )}
            </div>
            <div className="flex w-full shrink-0 flex-col gap-3 lg:w-64">
              <span className="text-xs font-medium text-foreground">{t('designer.palette.iconDialog.svgPreview')}</span>
              <div className="flex aspect-square w-full items-center justify-center rounded-2xl border border-border/80 bg-[repeating-conic-gradient(var(--muted)_0_25%,transparent_0_50%)] bg-[length:16px_16px] p-6">
                {result.ok && (
                  <img
                    src={svgIconDataUrl(result.svg, color)}
                    alt={t('designer.palette.iconDialog.svgPreview')}
                    className="h-full w-full object-contain"
                  />
                )}
              </div>
              <Button type="button" disabled={!result.ok} onClick={applyCode}>
                {t('designer.palette.iconDialog.svgUseCode')}
              </Button>
            </div>
          </main>
        )}
      </div>
    </DialogContent>
  )
}
