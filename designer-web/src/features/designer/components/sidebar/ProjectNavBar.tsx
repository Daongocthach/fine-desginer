import { useTranslation } from 'react-i18next'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { PROJECT_NAV_ITEMS, type ProjectNavItemId } from '../../constants/project-nav.constants'

export interface ProjectNavBarProps {
  isItemActive: (id: ProjectNavItemId) => boolean
  onSelect: (id: ProjectNavItemId) => void
}

/** Project destinations on one row: below the `2xl` width only the open one keeps its label, the rest are icons with a tooltip. */
export function ProjectNavBar({ isItemActive, onSelect }: ProjectNavBarProps) {
  const { t } = useTranslation()

  return (
    <nav
      className="flex min-w-0 flex-1 items-end gap-1 overflow-x-auto [scrollbar-width:none]"
      aria-label={t('designer.sidebar.projectTabsAria')}
    >
      {PROJECT_NAV_ITEMS.map((item) => {
        const active = isItemActive(item.id)
        const Icon = item.icon
        return (
          <SimpleTooltip key={item.id} content={t(item.labelKey)}>
            <Toggle
              pressed={active}
              // Re-selecting the open item is meaningful too (the workspace decides), so both states call onSelect.
              onPressedChange={() => onSelect(item.id)}
              aria-label={t(item.menuLabelKey)}
              className={cn(
                'relative shrink-0 gap-2 rounded-b-none px-3 text-muted-foreground transition-colors duration-150 hover:bg-accent/70 hover:text-foreground',
                "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:content-[''] after:transition-colors",
                'aria-pressed:bg-primary/8 aria-pressed:text-primary aria-pressed:after:bg-primary aria-pressed:hover:bg-primary/10 aria-pressed:hover:text-primary',
              )}
            >
              <Icon size={16} aria-hidden="true" />
              <span className={cn('text-xs font-medium', !active && 'max-2xl:hidden')}>{t(item.menuLabelKey)}</span>
            </Toggle>
          </SimpleTooltip>
        )
      })}
    </nav>
  )
}
