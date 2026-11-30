import { ChevronLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'

export interface SidebarCollapseChipProps {
  collapsed: boolean
  onClick: () => void
  /** Positioning (absolute offsets) supplied by the parent. */
  className?: string
}

/** Round collapse/expand handle on a panel's right edge, matching the dashboard sidebar. */
export function SidebarCollapseChip({ collapsed, onClick, className }: SidebarCollapseChipProps) {
  const { t } = useTranslation()
  const label = collapsed ? t('designer.sidebar.expandSidebar') : t('designer.sidebar.collapseSidebar')

  return (
    <SimpleTooltip content={label} side="right">
      <Button
        type="button"
        variant="outline"
        size="icon-xs"
        onClick={onClick}
        aria-label={label}
        className={cn(
          'absolute z-50 size-6 rounded-full text-muted-foreground shadow-sm hover:border-primary hover:bg-primary hover:text-primary-foreground max-md:hidden',
          className,
        )}
      >
        <ChevronLeft
          size={14}
          strokeWidth={2.5}
          aria-hidden="true"
          className={cn('transition-transform duration-200', collapsed && 'rotate-180')}
        />
      </Button>
    </SimpleTooltip>
  )
}
