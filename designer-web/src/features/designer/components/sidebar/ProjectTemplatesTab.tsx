import { useMemo, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { LayoutTemplate, Maximize2, Moon, Plus, Search, Sparkles, Sun, X } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import {
  LAYOUT_TEMPLATE_GROUPS,
  LAYOUT_TEMPLATES,
  TEMPLATE_SYMBOL_PREFIX,
  type LayoutTemplateKey,
  type LayoutTemplateMeta,
  type LayoutTemplateTheme,
  layoutTemplateSize,
} from '../../constants/layout-templates.constants'
import { DESIGNER_WIDGET_MIME, SYMBOL_PALETTE_TYPE } from '../../constants/palette.constants'
import { cn } from '@/utils/cn'
import { LayoutTemplatePreview } from '../LayoutTemplatePreview'

interface ProjectTemplatesTabProps {
  screenWidth: number
  screenHeight: number
  /** Inserts the template into the open screen. */
  onInsert: (key: LayoutTemplateKey, theme: LayoutTemplateTheme) => void
  disabled?: boolean
}

/**
 * Gallery of the built-in layout templates. A card shows a live thumbnail;
 * clicking it opens a large preview, and the template is only inserted from
 * there (or by dragging the card onto the canvas).
 */
export function ProjectTemplatesTab({
  screenWidth,
  screenHeight,
  onInsert,
  disabled = false,
}: ProjectTemplatesTabProps) {
  const { t } = useTranslation()
  // Light is the reference look (navy frame around white panels); each card keeps its own choice.
  const [themeChoices, setThemes] = useState<Partial<Record<LayoutTemplateKey, LayoutTemplateTheme>>>({})
  const themeOf = (key: LayoutTemplateKey): LayoutTemplateTheme => themeChoices[key] ?? 'light'
  const [search, setSearch] = useState('')
  const [previewKey, setPreviewKey] = useState<LayoutTemplateKey | null>(null)
  const preview = LAYOUT_TEMPLATES.find((template) => template.key === previewKey) ?? null

  const sizeOf = (template: LayoutTemplateMeta) =>
    layoutTemplateSize(template.key, { width: screenWidth, height: screenHeight })

  const groups = useMemo(() => {
    const query = search.trim().toLowerCase()
    const matches = LAYOUT_TEMPLATES.filter(
      (template) =>
        !query ||
        `${t(`designer.templates.items.${template.key}.name`)} ${t(`designer.templates.items.${template.key}.description`)}`
          .toLowerCase()
          .includes(query),
    )
    return LAYOUT_TEMPLATE_GROUPS.map((group) => ({
      id: group,
      title: t(`designer.templatesTab.groups.${group}`),
      items: matches.filter((template) => template.group === group),
    })).filter((group) => group.items.length > 0)
  }, [search, t])

  const handleDragStart = (event: DragEvent<HTMLButtonElement>, template: LayoutTemplateMeta) => {
    // Same payload as palette components: the canvas inserts it at the drop point.
    const payload = JSON.stringify({
      type: SYMBOL_PALETTE_TYPE,
      label: t(`designer.templates.items.${template.key}.name`),
      symbolId: `${TEMPLATE_SYMBOL_PREFIX}${template.key}:${themeOf(template.key)}`,
      defaultSize: sizeOf(template),
    })
    event.dataTransfer.setData(DESIGNER_WIDGET_MIME, payload)
    event.dataTransfer.setData('application/json', payload)
    event.dataTransfer.effectAllowed = 'copy'
  }

  const insert = (key: LayoutTemplateKey) => {
    onInsert(key, themeOf(key))
    setPreviewKey(null)
  }

  const themeControl = (key: LayoutTemplateKey, compact = false) => (
    <div
      role="group"
      aria-label={t('designer.templates.theme')}
      className="flex shrink-0 gap-0.5 rounded-lg border border-input bg-field p-0.5"
    >
      {(['light', 'dark'] as const).map((theme) => {
        const Icon = theme === 'light' ? Sun : Moon
        return (
          <Button
            key={theme}
            type="button"
            size="xs"
            variant={themeOf(key) === theme ? 'secondary' : 'ghost'}
            aria-pressed={themeOf(key) === theme}
            aria-label={t(`designer.templates.${theme}`)}
            title={t(`designer.templates.${theme}`)}
            onClick={() => setThemes((current) => ({ ...current, [key]: theme }))}
            className={compact ? 'h-6 px-1.5' : undefined}
          >
            <Icon size={12} aria-hidden="true" />
            {!compact && t(`designer.templates.${theme}`)}
          </Button>
        )
      })}
    </div>
  )

  return (
    <div className="flex h-full flex-col bg-white dark:bg-[#080e1a]">
      <div className="flex min-h-12 shrink-0 items-center gap-2 border-b border-slate-200/80 bg-slate-50/50 px-3 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <LayoutTemplate size={15} className="shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
        <h2 className="text-xs font-semibold text-slate-900 dark:text-white">{t('designer.templatesTab.title')}</h2>
        <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {LAYOUT_TEMPLATES.length}
        </span>
      </div>

      <div className="shrink-0 border-b border-slate-200/80 p-2.5 dark:border-slate-800/80">
        <div className="relative">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('designer.templatesTab.searchPlaceholder')}
            aria-label={t('designer.templatesTab.searchPlaceholder')}
            startIcon={<Search size={13} />}
            className="h-8 pl-8 pr-8 text-xs"
          />
          {search && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setSearch('')}
              aria-label={t('common.clearSearch')}
              className="absolute right-1 top-1/2 h-6 w-6 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X size={12} />
            </Button>
          )}
        </div>
        <p className="mt-2 px-0.5 text-[11px] text-muted-foreground">{t('designer.templatesTab.hint')}</p>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3 pb-8">
        {groups.length === 0 ? (
          <p className="rounded-md border border-dashed border-slate-200 px-3 py-4 text-center text-[11px] text-slate-400 dark:border-slate-800">
            {t('designer.templatesTab.noMatch')}
          </p>
        ) : (
          groups.map((group) => (
            <section key={group.id} aria-label={group.title} className="space-y-2">
              <div className="sticky top-0 z-10 -mx-3 flex items-center gap-2 bg-white/90 px-4 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 backdrop-blur dark:bg-[#080e1a]/90">
                <span>{group.title}</span>
                <span className="ml-auto font-mono">{group.items.length}</span>
              </div>
              <div className="grid grid-cols-1 gap-2.5">
                {group.items.map((template) => {
                  const name = t(`designer.templates.items.${template.key}.name`)
                  const Icon = template.icon
                  const size = sizeOf(template)
                  const featured = template.key === 'pumpStationOverview'
                  return (
                    <div
                      key={template.key}
                      className={cn(
                        'group/card min-w-0 overflow-hidden rounded-xl border bg-card shadow-xs transition hover:border-blue-400 hover:shadow-md dark:hover:border-blue-500',
                        featured
                          ? 'border-blue-300 ring-1 ring-blue-200/70 dark:border-blue-800 dark:ring-blue-900/60'
                          : 'border-border',
                      )}
                    >
                      {/* The live thumbnail contains widget buttons, so the card button is an overlay, not its parent. */}
                      <div className="relative">
                        <div
                          className={cn(
                            'w-full p-2',
                            themeOf(template.key) === 'dark'
                              ? 'bg-slate-900'
                              : 'bg-gradient-to-br from-slate-100 to-slate-200/70 dark:from-slate-800 dark:to-slate-900',
                          )}
                        >
                          <LayoutTemplatePreview
                            templateKey={template.key}
                            theme={themeOf(template.key)}
                            size={size}
                            maxHeight={featured ? 220 : 150}
                          />
                        </div>
                        {featured && (
                          <span className="pointer-events-none absolute left-3 top-3 flex items-center gap-1 rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white shadow">
                            <Sparkles size={11} aria-hidden="true" />
                            {t('designer.templatesTab.recommended')}
                          </span>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          draggable={!disabled}
                          disabled={disabled}
                          onDragStart={(event) => handleDragStart(event, template)}
                          onClick={() => setPreviewKey(template.key)}
                          title={t(`designer.templates.items.${template.key}.description`)}
                          aria-label={t('designer.templatesTab.previewNamed', { name })}
                          className="absolute inset-0 h-full w-full items-center justify-center rounded-none p-0 opacity-0 transition hover:bg-slate-950/35 hover:opacity-100 focus-visible:bg-slate-950/35 focus-visible:opacity-100"
                        >
                          <span className="flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-[11px] font-semibold text-slate-800 shadow">
                            <Maximize2 size={12} aria-hidden="true" />
                            {t('designer.templatesTab.previewNamed', { name: '' }).trim()}
                          </span>
                        </Button>
                      </div>
                      <div className="flex items-start gap-2 border-t border-border/70 px-2.5 py-2">
                        <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300">
                          <Icon size={13} aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12px] font-semibold text-slate-800 dark:text-slate-100">
                            {name}
                          </p>
                          <p className="line-clamp-2 text-[10.5px] leading-snug text-muted-foreground">
                            {t(`designer.templates.items.${template.key}.description`)}
                          </p>
                          <p className="mt-1 font-mono text-[10px] text-slate-400">
                            {t('designer.templatesTab.sizeLabel', size)}
                          </p>
                        </div>
                        {themeControl(template.key, true)}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          ))
        )}
      </div>

      <Dialog open={Boolean(preview)} onOpenChange={(open) => !open && setPreviewKey(null)}>
        <DialogContent className="flex max-h-[calc(100dvh-32px)] w-[min(1100px,calc(100vw-32px))] max-w-none flex-col gap-4">
          {preview && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle>{t(`designer.templates.items.${preview.key}.name`)}</DialogTitle>
                  <Badge variant="outline" size="sm">
                    {preview.fullScreen ? t('designer.templatesTab.fullScreen') : t('designer.templatesTab.sections')}
                  </Badge>
                </div>
                <DialogDescription>{t(`designer.templates.items.${preview.key}.description`)}</DialogDescription>
              </DialogHeader>
              {themeControl(preview.key)}
              <div className="min-h-0 overflow-auto rounded-lg bg-slate-50 p-3 dark:bg-slate-950">
                <LayoutTemplatePreview
                  templateKey={preview.key}
                  theme={themeOf(preview.key)}
                  size={sizeOf(preview)}
                  maxHeight={600}
                />
              </div>
              <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                <span className="mt-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                {t('designer.templatesTab.sampleNote')}
              </p>
              <p className="flex items-start gap-2 text-xs text-muted-foreground">
                <Maximize2 size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                {preview.fullScreen
                  ? t('designer.templatesTab.fullScreenInfo', { width: screenWidth, height: screenHeight })
                  : t('designer.templatesTab.sectionInfo')}
              </p>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setPreviewKey(null)}>
                  {t('common.cancel')}
                </Button>
                <Button type="button" onClick={() => insert(preview.key)} disabled={disabled}>
                  <Plus size={14} aria-hidden="true" />
                  {t('designer.templatesTab.insert')}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
