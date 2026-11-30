import { useTranslation } from 'react-i18next'
import { Redo2, Undo2 } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useDesignerActions, useDesignerStore } from '../../stores/designer.store'
import { formatShortcut } from '../../utils/shortcut.utils'

/** Undo / redo as one bordered group in the header. */
export function HeaderHistoryButtons() {
  const { t } = useTranslation()
  const { canUndo, canRedo } = useDesignerStore(
    useShallow((s) => ({ canUndo: s.past.length > 0, canRedo: s.future.length > 0 })),
  )
  const actions = useDesignerActions()

  return (
    <div className="flex h-9 items-center rounded-lg border border-border bg-card max-md:hidden">
      <SimpleTooltip content={`${t('designerHeader.undo')} (${formatShortcut(['mod', 'Z'])})`}>
        <span className="inline-flex">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-full rounded-r-none"
            onClick={actions.undo}
            disabled={!canUndo}
            aria-label={t('designerHeader.undo')}
          >
            <Undo2 size={16} />
          </Button>
        </span>
      </SimpleTooltip>
      <span aria-hidden="true" className="h-5 w-px bg-border" />
      <SimpleTooltip content={`${t('designerHeader.redo')} (${formatShortcut(['mod', 'shift', 'Z'])})`}>
        <span className="inline-flex">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-full rounded-l-none"
            onClick={actions.redo}
            disabled={!canRedo}
            aria-label={t('designerHeader.redo')}
          >
            <Redo2 size={16} />
          </Button>
        </span>
      </SimpleTooltip>
    </div>
  )
}
