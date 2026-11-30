import { LanguageSwitcher } from '@/common/components/LanguageSwitcher'
import { ThemeToggleButton } from '@/common/components/ThemeToggleButton'

/** Language + theme switchers grouped in one rounded pill; shared by the app header and the sign-in pages. */
export function HeaderControls() {
  return (
    <div className="flex items-center gap-0.5 rounded-full border border-border bg-card p-0.5 shadow-xs">
      <LanguageSwitcher variant="segment" />
      <span aria-hidden className="h-4 w-px bg-border" />
      <ThemeToggleButton size="icon-xs" iconSize={15} className="rounded-full" />
    </div>
  )
}
