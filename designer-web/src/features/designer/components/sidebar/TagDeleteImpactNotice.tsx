import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { ListTree, LoaderCircle, TriangleAlert } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { useTagUsages } from '../../hooks/useTagUsages'
import { tagDeleteImpact } from '../../utils/tag-delete-impact.utils'

interface TagDeleteImpactNoticeProps {
  projectId: string
  tagId: string
  /** Opens the tag cross-reference on this tag. */
  onShowUsages: () => void
}

/**
 * What deleting a tag changes, shown in the delete confirmation: the bindings
 * removed from screens and the other references (formulas, writes, scripts…)
 * that are left as broken references to fix by hand.
 */
export function TagDeleteImpactNotice({ projectId, tagId, onShowUsages }: TagDeleteImpactNoticeProps) {
  const { t } = useTranslation()
  const usagesQuery = useTagUsages(projectId)
  const impact = useMemo(
    () => (usagesQuery.data ? tagDeleteImpact(usagesQuery.data, tagId) : null),
    [tagId, usagesQuery.data],
  )

  if (usagesQuery.isPending)
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <LoaderCircle size={13} className="animate-spin" aria-hidden="true" />
        {t('designer.dataTab.deleteDialog.checking')}
      </p>
    )
  if (!impact)
    return (
      <p role="alert" className="text-xs text-destructive">
        {t('designer.dataTab.deleteDialog.checkFailed')}
      </p>
    )
  if (!impact.total) return <p className="text-xs text-muted-foreground">{t('designer.dataTab.deleteDialog.unused')}</p>

  return (
    <div className="space-y-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
      <p className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
        <TriangleAlert size={13} aria-hidden="true" />
        {t('designer.dataTab.deleteDialog.used', { count: impact.total, screens: impact.screens })}
      </p>
      <ul className="list-disc space-y-0.5 pl-5 text-foreground">
        {impact.bindings > 0 && (
          <li>{t('designer.dataTab.deleteDialog.bindingsRemoved', { count: impact.bindings })}</li>
        )}
        {impact.others > 0 && <li>{t('designer.dataTab.deleteDialog.othersBroken', { count: impact.others })}</li>}
      </ul>
      <Button type="button" variant="outline" size="xs" onClick={onShowUsages}>
        <ListTree aria-hidden="true" />
        <span>{t('designer.tagUsages.whereUsed')}</span>
      </Button>
    </div>
  )
}
