import { useTranslation } from 'react-i18next'
import { ListFilter } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { TagUsageFilter } from '@/features/tags/types'
import { cn } from '@/utils/cn'

/** `all` lists every tag; the others ask the server for used or unused tags only. */
export type TagUsageChoice = 'all' | TagUsageFilter

const CHOICES: readonly TagUsageChoice[] = ['all', 'used', 'unused']

interface TagUsageFilterMenuProps {
  value: TagUsageChoice
  onChange: (value: TagUsageChoice) => void
}

/** Filter button at the end of the source tabs: every tag, tags used on screens, or unused tags. */
export function TagUsageFilterMenu({ value, onChange }: TagUsageFilterMenuProps) {
  const { t } = useTranslation()
  const active = value !== 'all'
  const label = active
    ? `${t('designer.dataTab.usageFilter.label')}: ${t(`designer.dataTab.usageFilter.${value}`)}`
    : t('designer.dataTab.usageFilter.label')

  return (
    <DropdownMenu>
      <SimpleTooltip content={label}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label={label}
            data-usage-filter={value}
            className={cn(
              'relative size-6',
              active ? 'bg-primary/10 text-primary hover:text-primary' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <ListFilter className="size-3.5" aria-hidden="true" />
            {active && (
              <span aria-hidden="true" className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-primary" />
            )}
          </Button>
        </DropdownMenuTrigger>
      </SimpleTooltip>
      <DropdownMenuContent align="end" className="w-48 text-xs">
        <DropdownMenuLabel className="text-2xs font-medium text-muted-foreground">
          {t('designer.dataTab.usageFilter.label')}
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={value} onValueChange={(next) => onChange(next as TagUsageChoice)}>
          {CHOICES.map((choice) => (
            <DropdownMenuRadioItem key={choice} value={choice} className="text-xs">
              {t(`designer.dataTab.usageFilter.${choice}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
