import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { LocateFixed, Tag } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useProjectTags } from '@/features/tags/hooks'
import type { DesignerWidget } from '@/features/widgets/types'
import { resolveWidgetTagRefs, revealTagInSidebar } from '../../utils/widget-tag-refs.utils'

interface WidgetBoundTagsBarProps {
  widget: DesignerWidget
  projectId?: string
  onShowAll?: () => void
}

const MAX_VISIBLE_CHIPS = 3

/**
 * Compact strip under the inspector selection header showing which tags the
 * selected widget is bound to, even while viewing the Design tab.
 */
export function WidgetBoundTagsBar({ widget, projectId, onShowAll }: WidgetBoundTagsBarProps) {
  const { t } = useTranslation()
  const tagsQuery = useProjectTags(projectId, Boolean(projectId))
  const refs = useMemo(() => resolveWidgetTagRefs(widget, tagsQuery.data), [tagsQuery.data, widget])

  if (refs.length === 0) return null

  const visible = refs.slice(0, MAX_VISIBLE_CHIPS)
  const overflow = refs.slice(MAX_VISIBLE_CHIPS)

  return (
    <div
      data-bound-tags-bar={widget.id}
      className="flex flex-wrap items-center gap-1 border-b border-border bg-muted/30 px-3 py-1.5"
    >
      <Tag className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
      {visible.map((tag) => (
        <SimpleTooltip
          key={tag.id}
          content={
            <div className="space-y-0.5 text-left">
              <div className="font-mono text-2xs">{tag.name}</div>
              <div className="text-2xs text-muted-foreground">{t('designer.dataTab.clickToLocate')}</div>
            </div>
          }
        >
          <Button
            type="button"
            variant="secondary"
            size="xs"
            onClick={() => revealTagInSidebar(tag.id, tag.name)}
            className="h-5 max-w-[140px] gap-1 rounded-full px-2 text-2xs font-medium text-foreground hover:bg-primary/15 hover:text-primary"
          >
            <span className="truncate">{tag.shortName}</span>
          </Button>
        </SimpleTooltip>
      ))}
      {overflow.length > 0 && (
        <SimpleTooltip
          content={
            <div className="space-y-0.5 text-left">
              {overflow.map((tag) => (
                <div key={tag.id} className="font-mono text-2xs">
                  {tag.name}
                </div>
              ))}
            </div>
          }
        >
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={onShowAll}
            aria-label={t('designer.dataTab.moreBoundTags', { count: overflow.length })}
            className="h-5 gap-1 rounded-full px-1.5 text-2xs text-muted-foreground hover:text-foreground"
          >
            +{overflow.length}
            <LocateFixed className="size-3" aria-hidden="true" />
          </Button>
        </SimpleTooltip>
      )}
    </div>
  )
}
