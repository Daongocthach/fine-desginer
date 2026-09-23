import { useTranslation } from 'react-i18next'
import { Check, Globe } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@/i18n/config'
import { cn } from '@/lib/utils'

interface LanguageSwitcherProps {
  className?: string
  showLabel?: boolean
  variant?: 'header' | 'compact'
}

export default function LanguageSwitcher({ className, showLabel = false, variant = 'header' }: LanguageSwitcherProps) {
  const { i18n, t } = useTranslation()

  const currentLang = SUPPORTED_LANGUAGES.find((l) => i18n.language?.startsWith(l.code)) || SUPPORTED_LANGUAGES[0]

  const handleLanguageChange = (code: SupportedLanguage) => {
    void i18n.changeLanguage(code)
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          'inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors outline-none cursor-pointer',
          variant === 'header'
            ? 'p-2 text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary/20'
            : 'h-8 px-2.5 border border-border bg-card hover:bg-muted text-foreground',
          className,
        )}
        aria-label={t('common.selectLanguage')}
        title={t('common.selectLanguage')}
      >
        <Globe size={18} className="shrink-0" />
        {showLabel ? (
          <span className="text-xs font-medium">{currentLang.label}</span>
        ) : (
          <span className="text-[11px] font-semibold uppercase tracking-wider">{currentLang.code}</span>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-44 p-1">
        <div className="px-2 py-1.5 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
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
              <div className="flex items-center gap-2">
                <span className="text-sm leading-none" role="img" aria-label={lang.label}>
                  {lang.flag}
                </span>
                <span>{lang.label}</span>
              </div>
              {isSelected && <Check size={14} className="text-primary shrink-0" />}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
