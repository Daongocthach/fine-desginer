import { Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button, type ButtonProps } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import { selectResolvedTheme, useThemeStore } from '@/providers/theme'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

interface ThemeToggleButtonProps extends Pick<ButtonProps, 'size' | 'className'> {
  iconSize?: number
  iconStrokeWidth?: number
}

/** Icon button switching between light and dark theme; the label names the theme it switches to. */
export function ThemeToggleButton({
  size = 'icon',
  className,
  iconSize = 17,
  iconStrokeWidth,
}: ThemeToggleButtonProps) {
  const { t } = useTranslation()
  const isDark = useThemeStore(selectResolvedTheme) === 'dark'
  const toggleTheme = useThemeStore((state) => state.toggleTheme)
  const label = isDark ? t('common.themeLight') : t('common.themeDark')

  return (
    <SimpleTooltip content={label}>
      <Button
        type="button"
        variant="ghost"
        size={size}
        onClick={toggleTheme}
        aria-label={label}
        className={cn('text-foreground/80 hover:bg-primary/10 hover:text-primary', className)}
      >
        {isDark ? (
          <Sun
            size={iconSize}
            strokeWidth={iconStrokeWidth}
            className="transition-transform duration-300 hover:rotate-45"
          />
        ) : (
          <Moon
            size={iconSize}
            strokeWidth={iconStrokeWidth}
            className="transition-transform duration-300 hover:-rotate-12"
          />
        )}
      </Button>
    </SimpleTooltip>
  )
}
