import { useTranslation } from 'react-i18next'
import { ListChecks, Pencil } from 'lucide-react'
import { Button } from '@/common/components/ui/button'

/** Approve or change an outline the assistant proposed before building a screen. */
export function AgentOutlineActions({
  disabled,
  onBuild,
  onAdjust,
}: {
  disabled?: boolean
  onBuild: () => void
  onAdjust: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="mt-2 flex flex-wrap gap-1.5 border-t border-border pt-2">
      <Button size="sm" className="h-7 text-3xs" disabled={disabled} onClick={onBuild}>
        <ListChecks size={12} /> {t('designer.agent.outline.build')}
      </Button>
      <Button variant="outline" size="sm" className="h-7 text-3xs" disabled={disabled} onClick={onAdjust}>
        <Pencil size={12} /> {t('designer.agent.outline.adjust')}
      </Button>
    </div>
  )
}
