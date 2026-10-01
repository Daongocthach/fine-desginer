import { useTranslation } from 'react-i18next'
import fineLogoImg from '@/assets/images/fine-logo.png'
import { cn } from '@/utils/cn'

interface FineLogoProps {
  className?: string
  size?: number
}

export function FineLogo({ className, size = 38 }: FineLogoProps) {
  const { t } = useTranslation()
  return (
    <img
      src={fineLogoImg}
      alt={t('common.logoAlt')}
      width={size}
      height={size}
      className={cn('inline-block object-contain shrink-0 select-none', className)}
      style={{ width: size, height: size }}
      draggable={false}
    />
  )
}
