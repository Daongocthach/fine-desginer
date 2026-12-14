import { Languages } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'

/** Tells readers of another UI language that the guide is written in Vietnamese. */
export function GuideLanguageNotice({ className }: { className?: string }) {
  const { t, i18n } = useTranslation()
  if (i18n.language.startsWith('vi')) return null
  return (
    <p className={cn('flex items-center gap-2 text-xs text-muted-foreground', className)}>
      <Languages size={14} aria-hidden="true" />
      {t('settings.helpCenter.vietnameseOnly')}
    </p>
  )
}
