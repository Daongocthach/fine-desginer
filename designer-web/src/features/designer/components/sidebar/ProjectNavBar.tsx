import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { PROJECT_NAV_ITEMS, type ProjectNavItemId } from '../../constants/project-nav.constants'

export interface ProjectNavBarProps {
  isItemActive: (id: ProjectNavItemId) => boolean
  onSelect: (id: ProjectNavItemId) => void
}

/** All project destinations share one horizontally scrollable navigation strip. */
export function ProjectNavBar({ isItemActive, onSelect }: ProjectNavBarProps) {
  const { t } = useTranslation()
  const scrollRef = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ left: false, right: false })

  useEffect(() => {
    const element = scrollRef.current
    if (!element) return
    const updateEdges = () => {
      setEdges({
        left: element.scrollLeft > 1,
        right: element.scrollLeft + element.clientWidth < element.scrollWidth - 1,
      })
    }
    updateEdges()
    const observer = new ResizeObserver(updateEdges)
    observer.observe(element)
    if (element.firstElementChild) observer.observe(element.firstElementChild)
    element.addEventListener('scroll', updateEdges, { passive: true })
    return () => {
      observer.disconnect()
      element.removeEventListener('scroll', updateEdges)
    }
  }, [])

  const scroll = (direction: number) => {
    const element = scrollRef.current
    if (!element) return
    element.scrollBy({
      left: direction * Math.max(160, element.clientWidth * 0.7),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }

  const overflowing = edges.left || edges.right

  return (
    <nav className="flex h-full min-w-0 flex-1 items-end gap-1" aria-label={t('designer.sidebar.projectTabsAria')}>
      {overflowing && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="mb-1 shrink-0"
          disabled={!edges.left}
          aria-label={t('designer.sidebar.scrollMenuLeft')}
          onClick={() => scroll(-1)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </Button>
      )}
      <div ref={scrollRef} className="scrollbar-none min-w-0 flex-1 self-stretch overflow-x-auto">
        <div className="flex h-full w-max items-end gap-1">
          {PROJECT_NAV_ITEMS.map((item) => {
            const active = isItemActive(item.id)
            const Icon = item.icon
            return (
              <SimpleTooltip key={item.id} content={t(item.labelKey)}>
                <Toggle
                  pressed={active}
                  // Re-selecting the open item is meaningful too (the workspace decides), so both states call onSelect.
                  onPressedChange={() => onSelect(item.id)}
                  className={cn(
                    'relative shrink-0 gap-2 rounded-b-none px-3 text-muted-foreground transition-colors duration-150 hover:bg-accent/70 hover:text-foreground',
                    "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:content-[''] after:transition-colors",
                    'data-[state=on]:bg-primary/8 data-[state=on]:text-primary data-[state=on]:after:bg-primary data-[state=on]:hover:bg-primary/10 data-[state=on]:hover:text-primary',
                  )}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span className="text-xs font-medium">{t(item.menuLabelKey)}</span>
                </Toggle>
              </SimpleTooltip>
            )
          })}
        </div>
      </div>
      {overflowing && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="mb-1 shrink-0"
          disabled={!edges.right}
          aria-label={t('designer.sidebar.scrollMenuRight')}
          onClick={() => scroll(1)}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </Button>
      )}
    </nav>
  )
}
