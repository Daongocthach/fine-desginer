import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'

interface PaletteCategoryChipsProps {
  categories: readonly string[]
  /** `null` shows every category. */
  value: string | null
  onChange: (category: string | null) => void
  getLabel: (category: string) => string
}

const CHIP_CLASS = 'h-6 shrink-0 rounded-full border px-2.5 text-xs font-normal leading-none active:scale-100'

/** Pill filters above the widget palette: "All" plus one per category. */
export function PaletteCategoryChips({ categories, value, onChange, getLabel }: PaletteCategoryChipsProps) {
  const { t } = useTranslation()
  const chip = (category: string | null, label: string) => {
    const selected = value === category
    return (
      <Button
        key={category ?? '__all'}
        type="button"
        variant="ghost"
        aria-pressed={selected}
        onClick={() => onChange(category)}
        className={cn(
          CHIP_CLASS,
          selected
            ? 'border-primary bg-primary font-medium text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground'
            : 'border-border bg-muted/60 text-foreground/80 hover:bg-accent hover:text-foreground',
        )}
      >
        {label}
      </Button>
    )
  }

  return (
    <div
      role="group"
      aria-label={t('designer.sidebar.paletteFilterAria')}
      className="flex flex-wrap gap-1.5 px-3 pb-2.5"
    >
      {chip(null, t('designer.sidebar.paletteFilterAll'))}
      {categories.map((category) => chip(category, getLabel(category)))}
    </div>
  )
}
