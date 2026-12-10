import { useTranslation } from 'react-i18next'
import { PanelRight } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { formatShortcut } from '../../utils/shortcut.utils'

interface HeaderPanelToggleProps {
  open: boolean
  onToggle: () => void
}

/** Zalo-style toggle at the end of the header: tinted while the properties panel is open. */
export function HeaderPanelToggle({ open, onToggle }: HeaderPanelToggleProps) {
  const { t } = useTranslation()
  const label = open ? t('designerHeader.toggleRightClose') : t('designerHeader.toggleRightOpen')
  return (
    <SimpleTooltip content={`${label} (${formatShortcut(['mod', '\\'])})`}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onToggle}
        aria-label={label}
        aria-pressed={open}
        className={cn(
          'max-md:hidden',
          open ? 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary' : 'text-foreground/80',
        )}
      >
        <PanelRight size={18} />
      </Button>
    </SimpleTooltip>
  )
}
