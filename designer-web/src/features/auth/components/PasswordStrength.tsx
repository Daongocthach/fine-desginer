import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'
import { scorePassword } from '../utils/password-strength'

const LEVELS = [
  { key: 'weak', bar: 'bg-destructive', text: 'text-destructive' },
  { key: 'weak', bar: 'bg-destructive', text: 'text-destructive' },
  { key: 'fair', bar: 'bg-warning', text: 'text-warning' },
  { key: 'good', bar: 'bg-info', text: 'text-info' },
  { key: 'strong', bar: 'bg-success', text: 'text-success' },
] as const

/** Four-segment strength meter under the new password field. */
export function PasswordStrength({ password }: { password: string }) {
  const { t } = useTranslation()
  if (!password) return null
  const score = scorePassword(password)
  const level = LEVELS[score]

  return (
    <div className="flex items-center gap-3" aria-live="polite">
      <div className="grid flex-1 grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <div key={step} className={cn('h-1.5 rounded-full', step <= Math.max(score, 1) ? level.bar : 'bg-muted')} />
        ))}
      </div>
      <span className={cn('text-xs font-medium', level.text)}>{t(`profile.strength.${level.key}`)}</span>
    </div>
  )
}
