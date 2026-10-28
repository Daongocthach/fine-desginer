import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { cn } from '@/utils/cn'
import { PROJECT_NAV_ITEMS, PROJECT_NAV_MENU, ProjectNavItemId } from '../../constants/project-nav.constants'

export interface ProjectNavBarProps {
  isItemActive: (id: ProjectNavItemId) => boolean
  onSelect: (id: ProjectNavItemId) => void
}

const ITEMS_BY_ID = new Map(PROJECT_NAV_ITEMS.map((item) => [item.id, item]))

const MENU_BUTTON_CLASS_NAME =
  "relative h-6 shrink-0 cursor-pointer gap-1 rounded-none px-2 py-0 transition-colors hover:bg-transparent focus-visible:ring-0 focus-visible:outline-none focus:outline-none after:absolute after:inset-x-2 after:-bottom-0.5 after:h-0.5 after:rounded-full after:content-['']"

function menuButtonClassName(active: boolean) {
  return cn(
    MENU_BUTTON_CLASS_NAME,
    active
      ? 'text-primary after:bg-primary hover:text-primary data-[state=open]:text-primary'
      : 'text-foreground/70 after:bg-transparent hover:text-foreground data-[state=open]:text-foreground',
  )
}

/** Weight sits on a span: the global `button { font: inherit }` rule overrides it on the button. */
function MenuLabel({ active, children }: { active: boolean; children: ReactNode }) {
  return <span className={active ? 'font-semibold' : 'font-medium'}>{children}</span>
}

/** Level-0 project navigation, shown in the designer header as a macOS-style text menu bar. */
export function ProjectNavBar({ isItemActive, onSelect }: ProjectNavBarProps) {
  const { t } = useTranslation()

  return (
    <nav
      className="flex min-w-0 items-center gap-0.5 overflow-x-auto text-xs scrollbar-none"
      aria-label={t('designer.sidebar.projectTabsAria')}
    >
      {PROJECT_NAV_MENU.map((entry) => {
        if (entry.kind === 'item') {
          const item = ITEMS_BY_ID.get(entry.id)
          if (!item) return null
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
              className={menuButtonClassName(active)}
            >
              <MenuLabel active={active}>{t(item.menuLabelKey)}</MenuLabel>
            </Button>
          )
        }

        const active = entry.items.some(isItemActive)
        return (
          <DropdownMenu key={entry.id}>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" className={menuButtonClassName(active)}>
                <MenuLabel active={active}>{t(entry.labelKey)}</MenuLabel>
                <ChevronDown size={12} className="opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56 p-1.5">
              {entry.items.map((id) => {
                const item = ITEMS_BY_ID.get(id)
                if (!item) return null
                const itemActive = isItemActive(id)
                return (
                  <DropdownMenuItem
                    key={id}
                    onClick={() => onSelect(id)}
                    title={t(item.labelKey)}
                    className={cn(
                      'flex cursor-pointer items-center justify-between px-2.5 py-1.5 text-xs',
                      itemActive && 'bg-primary/10 font-medium text-primary',
                    )}
                  >
                    <span>{t(item.menuLabelKey)}</span>
                    {itemActive && <Check size={13} className="text-primary" />}
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        )
      })}
    </nav>
  )
}
