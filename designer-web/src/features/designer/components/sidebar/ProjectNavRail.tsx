import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import { PROJECT_NAV_ITEMS, ProjectNavItemId } from '../../constants/project-nav.constants'

export interface ProjectNavRailProps {
  isItemActive: (id: ProjectNavItemId) => boolean
  onSelect: (id: ProjectNavItemId) => void
}

export function ProjectNavRail({ isItemActive, onSelect }: ProjectNavRailProps) {
  const { t } = useTranslation()

  return (
    <nav
      className="flex w-[86px] shrink-0 flex-col items-center border-r border-slate-200/80 bg-slate-50/75 pt-3 pb-6 sm:pb-8 px-1.5 dark:border-slate-800/80 dark:bg-[#070d18] overflow-y-auto scrollbar-none [padding-bottom:max(1.5rem,env(safe-area-inset-bottom,0px)+0.75rem)]"
      aria-label={t('designer.sidebar.projectTabsAria')}
    >
      <div className="flex w-full flex-col items-center gap-1.5">
        {PROJECT_NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = isItemActive(item.id)
          const label = t(item.labelKey)
          const shortLabel = t(item.shortLabelKey)

          return (
            <Button
              key={item.id}
              type="button"
              variant="ghost"
              onClick={(event) => {
                event.currentTarget.blur()
                onSelect(item.id)
              }}
              title={label}
              aria-label={label}
              className={cn(
                'relative flex h-auto w-full flex-col items-center justify-center py-2.5 px-1 whitespace-normal transition-all gap-1.5 cursor-pointer min-h-[56px] focus-visible:ring-0 focus-visible:outline-none focus:outline-none',
                active
                  ? 'bg-blue-600 text-white shadow-xs font-semibold hover:bg-blue-600 hover:text-white'
                  : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-white',
              )}
            >
              <Icon size={20} className="shrink-0" />
              <span className="w-full text-center text-[10.5px] font-medium leading-tight tracking-tight break-words [word-break:break-word] hyphens-auto px-0.5">
                {shortLabel}
              </span>
            </Button>
          )
        })}
      </div>
    </nav>
  )
}
