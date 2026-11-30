import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, Globe } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@/i18n/config'
import { cn } from '@/utils/cn'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

interface LanguageSwitcherProps {
  className?: string
  showLabel?: boolean
  variant?: 'header' | 'compact' | 'pill' | 'segment'
}

export function LanguageSwitcher({ className, showLabel = false, variant = 'header' }: LanguageSwitcherProps) {
  const { i18n, t } = useTranslation()

  const currentLang = SUPPORTED_LANGUAGES.find((l) => i18n.language?.startsWith(l.code)) || SUPPORTED_LANGUAGES[0]

  const handleLanguageChange = (code: SupportedLanguage) => {
    void i18n.changeLanguage(code)
  }

  return (
    <DropdownMenu>
      <SimpleTooltip content={t('common.selectLanguage')}>
        <DropdownMenuTrigger
          className={cn(
            'inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors outline-none cursor-pointer',
            variant === 'segment'
              ? 'h-7 gap-1 rounded-full pl-2 pr-1.5 text-foreground/80 hover:bg-primary/10 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring'
              : variant === 'header'
                ? 'h-8 px-2 text-foreground/80 hover:text-primary hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-primary/20 rounded-lg'
                : variant === 'pill'
                  ? 'h-8 px-2.5 rounded-full bg-muted text-foreground/80 hover:bg-accent hover:text-foreground'
                  : 'h-8 px-2.5 border border-border bg-card hover:bg-muted text-foreground rounded-lg',
            className,
          )}
          aria-label={t('common.selectLanguage')}
        >
          <Globe size={variant === 'pill' ? 15 : 16} className="shrink-0" />
          {showLabel ? (
            <span className="text-xs font-medium">{currentLang.label}</span>
          ) : (
            <span className="text-xs font-semibold uppercase">{currentLang.code}</span>
          )}
          {(variant === 'pill' || variant === 'segment') && (
            <ChevronDown size={13} className="shrink-0 opacity-70" />
          )}
        </DropdownMenuTrigger>
      </SimpleTooltip>

      <DropdownMenuContent align="end" className="w-44 p-1">
        <div className="px-2 py-1.5 text-2xs font-semibold text-muted-foreground uppercase tracking-wider">
          {t('common.selectLanguage')}
        </div>
        {SUPPORTED_LANGUAGES.map((lang) => {
          const isSelected = currentLang.code === lang.code
          return (
            <DropdownMenuItem
              key={lang.code}
              onClick={() => handleLanguageChange(lang.code)}
              className={cn(
                'flex items-center justify-between px-2.5 py-1.5 text-xs rounded-md cursor-pointer transition-colors',
                isSelected && 'bg-primary/10 text-primary font-medium',
              )}
            >
              <span lang={lang.code}>{lang.label}</span>
              {isSelected && <Check size={14} className="text-primary shrink-0" />}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
