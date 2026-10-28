import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import { PROJECT_NAV_ITEMS, ProjectNavItemId } from '../../constants/project-nav.constants'

export interface ProjectNavBarProps {
  isItemActive: (id: ProjectNavItemId) => boolean
  onSelect: (id: ProjectNavItemId) => void
}

const TEXT_ITEMS = PROJECT_NAV_ITEMS.filter((item) => !item.pillIcon)
const PILL_ITEMS = PROJECT_NAV_ITEMS.filter((item) => item.pillIcon)

/** Level-0 project navigation in the designer header: underlined text items, then icon pills. */
export function ProjectNavBar({ isItemActive, onSelect }: ProjectNavBarProps) {
  const { t } = useTranslation()

  return (
    <nav
      className="flex min-w-0 flex-wrap items-center gap-x-8 gap-y-1 text-sm"
      aria-label={t('designer.sidebar.projectTabsAria')}
    >
      {TEXT_ITEMS.map((item) => {
        const active = isItemActive(item.id)
        return (
          <Button
            key={item.id}
            type="button"
            variant="ghost"
            onClick={(event) => {
              event.currentTarget.blur()
              onSelect(item.id)
            }}
            title={t(item.labelKey)}
            aria-pressed={active}
            className={cn(
              'relative h-9 shrink-0 cursor-pointer rounded-none px-0 py-0 transition-colors hover:bg-transparent focus-visible:ring-0 focus-visible:outline-none focus:outline-none',
              "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:content-['']",
              active
                ? 'text-primary after:bg-primary hover:text-primary'
                : 'text-muted-foreground after:bg-transparent hover:text-foreground',
            )}
          >
            {/* Weight sits on the span: the global `button { font: inherit }` rule overrides it on the button. */}
            <span className={active ? 'font-semibold' : 'font-medium'}>{t(item.menuLabelKey)}</span>
          </Button>
        )
      })}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {PILL_ITEMS.map((item) => {
          const active = isItemActive(item.id)
          const Icon = item.pillIcon
          return (
            <Button
              key={item.id}
              type="button"
              variant="ghost"
              onClick={(event) => {
                event.currentTarget.blur()
                onSelect(item.id)
              }}
              title={t(item.labelKey)}
              aria-pressed={active}
              className={cn(
                'h-9 shrink-0 cursor-pointer gap-2 px-3.5 transition-colors',
                active
                  ? 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary'
                  : 'bg-muted text-foreground/80 hover:bg-primary/10 hover:text-primary',
              )}
            >
              {Icon && <Icon size={16} />}
              <span className="font-medium">{t(item.menuLabelKey)}</span>
            </Button>
          )
        })}
      </div>
    </nav>
  )
}
