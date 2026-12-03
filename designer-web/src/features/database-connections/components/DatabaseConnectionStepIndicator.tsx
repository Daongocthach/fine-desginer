import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Separator } from '@/common/components/ui/separator'
import { cn } from '@/utils/cn'
import type { FormStep } from './DatabaseConnectionFormDialog.utils'

const STEPS: FormStep[] = [1, 2]

export function StepIndicator({ step }: { step: FormStep }) {
  const { t } = useTranslation()
  const labels: Record<FormStep, string> = {
    1: t('databaseConnections.form.stepGeneral'),
    2: t('databaseConnections.form.stepServer'),
  }
  return (
    <ol className="flex items-center gap-2" aria-label={t('databaseConnections.form.stepsLabel')}>
      {STEPS.map((item, index) => {
        const done = item < step
        const current = item === step
        return (
          <li key={item} className="flex min-w-0 flex-1 items-center gap-2">
            <span
              aria-current={current ? 'step' : undefined}
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                current && 'border-primary bg-primary text-primary-foreground',
                done && 'border-primary text-primary',
                !current && !done && 'text-muted-foreground',
              )}
            >
              {done ? <Check className="size-3.5" /> : item}
            </span>
            <span className={cn('truncate text-sm', current ? 'font-medium text-foreground' : 'text-muted-foreground')}>
              {labels[item]}
            </span>
            {index < STEPS.length - 1 && <Separator className="w-auto flex-1" />}
          </li>
        )
      })}
    </ol>
  )
}
