import { useTranslation } from 'react-i18next'
import { ArrowRightLeft, BellRing, Copy, Workflow, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Separator } from '@/common/components/ui/separator'
export interface TagRowMenuProps {
  name: string
  /** Muted line under the name, e.g. the type and scope. */
  detail?: string
  isVariable: boolean
  canEdit: boolean
  /** Hidden while picking: the usages dialog picks tags through the tag manager itself. */
  showUsages: boolean
  onMonitor: () => void
  /** Points the canvas at the widgets using the tag. */
  onWhereUsed: () => void
  /** Opens the tag cross-reference dialog (replace tag). */
  onReplaceTag: () => void
  onCopySnippet: () => void
  onEdit: () => void
  onDelete: () => void
}

/** Actions of one tag row (the tag manager has no details panel). */
export function TagRowMenu({
  name,
  detail,
  isVariable,
  canEdit,
  showUsages,
  onMonitor,
  onWhereUsed,
  onReplaceTag,
  onCopySnippet,
  onEdit,
  onDelete,
}: TagRowMenuProps) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col">
      <div className="px-2 py-1.5">
        <div className="text-xs font-medium break-all">{name}</div>
        {detail && <div className="mt-0.5 text-2xs text-muted-foreground">{detail}</div>}
      </div>
      <Separator className="my-1" />
      <Button
        variant="ghost"
        size="xs"
        className="w-full justify-start [&_svg]:size-3.5 [&_svg]:text-muted-foreground"
        onClick={onMonitor}
      >
        <BellRing aria-hidden="true" />
        {t('monitoring.tagDialog.open')}
      </Button>
      {showUsages && (
        <Button
          variant="ghost"
          size="xs"
          className="w-full justify-start [&_svg]:size-3.5 [&_svg]:text-muted-foreground"
          onClick={onWhereUsed}
        >
          <Workflow aria-hidden="true" />
          {t('designer.tagUsages.whereUsed')}
        </Button>
      )}
      {showUsages && (
        <Button
          variant="ghost"
          size="xs"
          className="w-full justify-start [&_svg]:size-3.5 [&_svg]:text-muted-foreground"
          onClick={onReplaceTag}
        >
          <ArrowRightLeft aria-hidden="true" />
          {t('designer.tagUsages.replaceMenu')}
        </Button>
      )}
      {(isVariable || canEdit) && <Separator className="my-1" />}
      {isVariable && (
        <Button
          variant="ghost"
          size="xs"
          className="w-full justify-start [&_svg]:size-3.5 [&_svg]:text-muted-foreground"
          onClick={onCopySnippet}
        >
          <Copy aria-hidden="true" />
          {t('variables.copySnippet')}
        </Button>
      )}
      {canEdit && (
        <>
          <Button
            variant="ghost"
            size="xs"
            className="w-full justify-start [&_svg]:size-3.5 [&_svg]:text-muted-foreground"
            onClick={onEdit}
          >
            <Pencil aria-hidden="true" />
            {isVariable ? t('variables.edit') : t('designer.dataTab.renameTag')}
          </Button>
          <Separator className="my-1" />
          <Button variant="ghost" size="xs" className="w-full justify-start [&_svg]:size-3.5" onClick={onDelete}>
            <Trash2 className="text-destructive" aria-hidden="true" />
            <span className="text-destructive">{t('designer.dataTab.deleteTag')}</span>
          </Button>
        </>
      )}
    </div>
  )
}
