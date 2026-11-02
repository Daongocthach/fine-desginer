import { SidebarPanelTitle } from '@/common/components/ui/sidebar-panel'
import { useMemo, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Maximize2, MoreVertical, Plus, Search, X } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Input } from '@/common/components/ui/input'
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
import { LayoutTemplatePreview } from '../LayoutTemplatePreview'

/** Templates are inserted in their reference look (navy frame around white panels). */
const TEMPLATE_THEME: LayoutTemplateTheme = 'light'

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
      symbolId: `${TEMPLATE_SYMBOL_PREFIX}${template.key}:${TEMPLATE_THEME}`,
      defaultSize: sizeOf(template),
    })
    event.dataTransfer.setData(DESIGNER_WIDGET_MIME, payload)
    event.dataTransfer.setData('application/json', payload)
    event.dataTransfer.effectAllowed = 'copy'
  }

  const insert = (key: LayoutTemplateKey) => {
    onInsert(key, TEMPLATE_THEME)
    setPreviewKey(null)
  }

  return (
    <div className="flex h-full flex-col bg-card">
      <div className="flex min-h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <SidebarPanelTitle>{t('designer.templatesTab.title')}</SidebarPanelTitle>
          <Badge variant="secondary" shape="pill" size="sm" className="px-2 py-0.5 text-muted-foreground tabular-nums">
            {LAYOUT_TEMPLATES.length}
          </Badge>
        </div>
      </div>

      <div className="shrink-0 px-3 pt-2.5 pb-2">
        <div className="relative">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('designer.templatesTab.searchPlaceholder')}
            aria-label={t('designer.templatesTab.searchPlaceholder')}
            startIcon={<Search size={15} />}
            className="pr-8"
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
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-2 pb-8">
        {groups.length === 0 ? (
          <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-2xs text-muted-foreground">
            {t('designer.templatesTab.noMatch')}
          </p>
        ) : (
          groups.map((group) => (
            <section key={group.id} aria-label={group.title} className="space-y-2">
              <div
                hidden={groups.length < 2}
                className="sticky top-0 z-10 -mx-3 flex items-center gap-2 bg-card/90 px-3 py-1 text-xs font-semibold text-foreground backdrop-blur"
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
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                      {/* The live thumbnail contains widget buttons, so the card button is an overlay, not its parent. */}
                      <div className="relative flex h-36 items-center justify-center overflow-hidden rounded-md bg-muted px-2">
                        <LayoutTemplatePreview
                          templateKey={template.key}
                          theme={TEMPLATE_THEME}
                          size={size}
                          maxHeight={132}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          draggable={!disabled}
                          disabled={disabled}
                          onDragStart={(event) => handleDragStart(event, template)}
                          onClick={() => setPreviewKey(template.key)}
                          aria-label={t('designer.templatesTab.previewNamed', { name })}
                          className="absolute inset-0 h-full w-full items-end justify-end rounded-none p-2 hover:bg-foreground/10 focus-visible:bg-foreground/10"
                        >
                          <span className="flex items-center gap-1.5 rounded-full border border-border bg-card/95 px-3 py-1 text-2xs font-semibold text-foreground">
                            <Maximize2 size={12} aria-hidden="true" />
                            {t('designer.templatesTab.previewNamed', { name: '' }).trim()}
                          </span>
                        </Button>
                      </div>
                    </Card>
                  )
                })}
              </div>
            </section>
          ))
        )}
      </div>

      <Dialog open={Boolean(preview)} onOpenChange={(open) => !open && setPreviewKey(null)}>
        <DialogContent
          aria-describedby={undefined}
          className="flex max-h-[calc(100dvh-32px)] w-[min(1600px,calc(100vw-32px))] max-w-none flex-col gap-4 sm:max-w-none"
        >
          {preview && (
            <>
              <DialogHeader>
                <DialogTitle>{t(`designer.templates.items.${preview.key}.name`)}</DialogTitle>
              </DialogHeader>
              <div className="flex min-h-0 justify-center overflow-auto rounded-lg bg-muted p-3">
                <LayoutTemplatePreview
                  templateKey={preview.key}
                  theme={TEMPLATE_THEME}
                  size={sizeOf(preview)}
                  maxHeight={760}
                />
              </div>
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
