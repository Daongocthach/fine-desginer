import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Tag } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useProjectTags } from '@/features/tags/hooks'
import type { DesignerWidget } from '@/features/widgets/types'
import { resolveWidgetTagRefs, revealTagInSidebar } from '../utils/widget-tag-refs.utils'

interface WidgetBindingPillProps {
  widget: DesignerWidget
  projectId?: string
  zoom: number
}

/**
 * Compact floating tag pill rendered next to a selected bound widget on the canvas.
 * Counter-scales by `1 / zoom` so the label stays crisp at any canvas zoom level.
 */
export function WidgetBindingPill({ widget, projectId, zoom }: WidgetBindingPillProps) {
  const { t } = useTranslation()
  const tagsQuery = useProjectTags(projectId, Boolean(projectId))
  const refs = useMemo(() => resolveWidgetTagRefs(widget, tagsQuery.data), [tagsQuery.data, widget])

  if (refs.length === 0) return null

  const primary = refs[0]
  const extraCount = refs.length - 1
  const namesPreview = refs.slice(0, 5).map((item) => item.name)
  const tooltipText = (
    <div className="space-y-0.5 text-left">
      {namesPreview.map((name) => (
        <div key={name} className="font-mono text-2xs">
          {name}
        </div>
      ))}
      {refs.length > 5 && <div className="text-2xs text-muted-foreground">+{refs.length - 5}</div>}
      <div className="pt-0.5 text-2xs text-muted-foreground">{t('designer.dataTab.clickToLocate')}</div>
    </div>
  )

  return (
    <div
      className="pointer-events-auto absolute left-0 top-full z-20"
      style={{
        marginTop: 6 / zoom,
        transform: `scale(${1 / zoom})`,
        transformOrigin: 'top left',
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <SimpleTooltip content={tooltipText} side="bottom">
        <Button
          type="button"
          variant="outline"
          size="xs"
          data-widget-binding-pill={widget.id}
          aria-label={t('designer.dataTab.locateTagAria', { name: primary.name })}
          onClick={() => revealTagInSidebar(primary.id, primary.name)}
          className="h-5 max-w-[200px] gap-1 rounded-full border-primary/40 bg-background/95 px-2 text-2xs font-medium text-foreground shadow-sm backdrop-blur-xs hover:border-primary hover:bg-accent"
        >
          <Tag className="size-3 shrink-0 text-primary" aria-hidden="true" />
          <span className="truncate">{primary.shortName}</span>
          {extraCount > 0 && (
            <span className="shrink-0 rounded-full bg-primary/15 px-1 text-3xs font-semibold text-primary">
              +{extraCount}
            </span>
          )}
        </Button>
      </SimpleTooltip>
    </div>
  )
}
