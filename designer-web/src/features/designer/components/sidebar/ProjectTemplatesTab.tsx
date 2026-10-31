import { useMemo, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Maximize2, Moon, MoreVertical, Plus, Search, Sun, X } from 'lucide-react'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Input } from '@/common/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/common/components/ui/toggle-group'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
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
    <ToggleGroup
      type="single"
      size="xs"
      value={themeOf(key)}
      onValueChange={(value) => value && setThemes((current) => ({ ...current, [key]: value as LayoutTemplateTheme }))}
      aria-label={t('designer.templates.theme')}
      className="flex shrink-0 gap-0.5 rounded-lg border border-input bg-field p-0.5"
    >
      {(['light', 'dark'] as const).map((theme) => {
        const Icon = theme === 'light' ? Sun : Moon
        return (
          <SimpleTooltip key={theme} content={t(`designer.templates.${theme}`)}>
            <ToggleGroupItem
              value={theme}
              aria-label={t(`designer.templates.${theme}`)}
              className={cn(
                'gap-2 px-2.5 data-[state=on]:border data-[state=on]:border-border data-[state=on]:bg-secondary data-[state=on]:text-secondary-foreground',
                compact && 'h-6 px-1.5',
              )}
            >
              <Icon size={12} aria-hidden="true" />
              {!compact && t(`designer.templates.${theme}`)}
            </ToggleGroupItem>
          </SimpleTooltip>
        )
      })}
    </ToggleGroup>
  )

  return (
    <div className="flex h-full flex-col bg-card">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
        <h2 className="text-base font-semibold text-foreground">{t('designer.templatesTab.title')}</h2>
        <Badge variant="secondary" shape="pill" className="text-2xs text-muted-foreground tabular-nums">
          {LAYOUT_TEMPLATES.length}
        </Badge>
      </div>

      <div className="shrink-0 border-b border-border px-4 py-3">
        <div className="relative">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('designer.templatesTab.searchPlaceholder')}
            aria-label={t('designer.templatesTab.searchPlaceholder')}
            startIcon={<Search size={15} />}
            className="pr-8 text-xs"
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
        <p className="mt-2 px-0.5 text-2xs leading-snug text-muted-foreground">{t('designer.templatesTab.hint')}</p>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3 pb-8">
        {groups.length === 0 ? (
          <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-2xs text-muted-foreground">
            {t('designer.templatesTab.noMatch')}
          </p>
        ) : (
          groups.map((group) => (
            <section key={group.id} aria-label={group.title} className="space-y-2">
              <div
                hidden={groups.length < 2}
                className="sticky top-0 z-10 -mx-4 flex items-center gap-2 bg-card/90 px-4 py-1 text-xs font-semibold text-foreground backdrop-blur"
              >
                <span>{group.title}</span>
                <span className="ml-auto font-mono font-medium text-muted-foreground">{group.items.length}</span>
              </div>
              <div className="grid grid-cols-1 gap-2.5">
                {group.items.map((template) => {
                  const name = t(`designer.templates.items.${template.key}.name`)
                  const size = sizeOf(template)
                  return (
                    <Card
                      key={template.key}
                      className="group/card min-w-0 p-3 transition-colors duration-150 hover:border-primary/40"
                    >
                      <div className="mb-2.5 flex items-center gap-2">
                        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{name}</p>
                        <DropdownMenu>
                          <SimpleTooltip content={t('common.actions')}>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                className="shrink-0 text-muted-foreground"
                                aria-label={t('common.actions')}
                              >
                                <MoreVertical size={15} aria-hidden="true" />
                              </Button>
                            </DropdownMenuTrigger>
                          </SimpleTooltip>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem onSelect={() => setPreviewKey(template.key)}>
                              <Maximize2 size={14} aria-hidden="true" />
                              {t('designer.templatesTab.previewNamed', { name: '' }).trim()}
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={disabled} onSelect={() => insert(template.key)}>
                              <Plus size={14} aria-hidden="true" />
                              {t('designer.templatesTab.insert')}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuLabel className="text-2xs text-muted-foreground">
                              {t('designer.templates.theme')}
                            </DropdownMenuLabel>
                            <DropdownMenuRadioGroup
                              value={themeOf(template.key)}
                              onValueChange={(value) =>
                                setThemes((current) => ({ ...current, [template.key]: value as LayoutTemplateTheme }))
                              }
                            >
                              <DropdownMenuRadioItem value="light">
                                {t('designer.templates.light')}
                              </DropdownMenuRadioItem>
                              <DropdownMenuRadioItem value="dark">{t('designer.templates.dark')}</DropdownMenuRadioItem>
                            </DropdownMenuRadioGroup>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                      {/* The live thumbnail contains widget buttons, so the card button is an overlay, not its parent. */}
                      <div
                        className={cn(
                          'relative flex h-24 items-center overflow-hidden rounded-md px-2',
                          themeOf(template.key) === 'dark' ? 'bg-black/90' : 'bg-muted',
                        )}
                      >
                        <LayoutTemplatePreview
                          templateKey={template.key}
                          theme={themeOf(template.key)}
                          size={size}
                          maxHeight={84}
                        />
                        <SimpleTooltip content={t(`designer.templates.items.${template.key}.description`)}>
                          <Button
                            type="button"
                            variant="ghost"
                            draggable={!disabled}
                            disabled={disabled}
                            onDragStart={(event) => handleDragStart(event, template)}
                            onClick={() => setPreviewKey(template.key)}
                            aria-label={t('designer.templatesTab.previewNamed', { name })}
                            className="absolute inset-0 h-full w-full items-center justify-center rounded-none p-0 opacity-0 transition hover:bg-black/35 hover:opacity-100 focus-visible:bg-black/35 focus-visible:opacity-100"
                          >
                            <span className="flex items-center gap-1.5 rounded-full bg-card/95 px-3 py-1 text-2xs font-semibold text-foreground shadow">
                              <Maximize2 size={12} aria-hidden="true" />
                              {t('designer.templatesTab.previewNamed', { name: '' }).trim()}
                            </span>
                          </Button>
                        </SimpleTooltip>
                      </div>
                      <p className="mt-2.5 line-clamp-2 text-xs leading-snug text-muted-foreground">
                        {t(`designer.templates.items.${template.key}.description`)}
                      </p>
                      <p className="mt-1 text-2xs tabular-nums text-muted-foreground">
                        {t('designer.templatesTab.sizeLabel', size)}
                      </p>
                    </Card>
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
              <div className="min-h-0 overflow-auto rounded-lg bg-muted p-3">
                <LayoutTemplatePreview
                  templateKey={preview.key}
                  theme={themeOf(preview.key)}
                  size={sizeOf(preview)}
                  maxHeight={600}
                />
              </div>
              <Alert variant="warning" role="status" className="border-transparent px-3 py-2">
                <AlertDescription className="flex items-start gap-2">
                  <span className="mt-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-warning" aria-hidden="true" />
                  {t('designer.templatesTab.sampleNote')}
                </AlertDescription>
              </Alert>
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
