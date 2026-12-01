import { useTranslation } from 'react-i18next'
import { Redo2, Undo2 } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useDesignerActions, useDesignerStore } from '../../stores/designer.store'
import { formatShortcut } from '../../utils/shortcut.utils'

/** Undo / redo as two quiet icon buttons in the header. */
export function HeaderHistoryButtons() {
  const { t } = useTranslation()
  const { canUndo, canRedo } = useDesignerStore(
    useShallow((s) => ({ canUndo: s.past.length > 0, canRedo: s.future.length > 0 })),
  )
  const actions = useDesignerActions()

  return (
    <div className="flex h-9 items-center gap-0.5 max-md:hidden">
      <SimpleTooltip content={`${t('designerHeader.undo')} (${formatShortcut(['mod', 'Z'])})`}>
        <span className="inline-flex">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-foreground/80 hover:text-foreground"
            onClick={actions.undo}
            disabled={!canUndo}
            aria-label={t('designerHeader.undo')}
          >
            <Undo2 size={16} />
          </Button>
        </span>
      </SimpleTooltip>
      <SimpleTooltip content={`${t('designerHeader.redo')} (${formatShortcut(['mod', 'shift', 'Z'])})`}>
        <span className="inline-flex">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-foreground/80 hover:text-foreground"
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
