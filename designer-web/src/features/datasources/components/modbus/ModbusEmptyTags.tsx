import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ScanSearch } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'

/** First run: PLC read option when no tags yet (add button is already in the top toolbar). */
export function ModbusEmptyTags({ canEdit, onRead }: { canEdit: boolean; onRead: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-full flex-col items-center justify-center py-10 text-center">
      <h3 className="text-base font-semibold text-foreground">{t('modbus.manager.emptyTitle')}</h3>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{t('modbus.manager.emptyDescription')}</p>
      {canEdit && (
        <div className="mt-6 flex w-full max-w-sm justify-center">
          <EmptyChoice
            icon={<ScanSearch className="size-5" aria-hidden="true" />}
            title={t('modbus.manager.readRange')}
            description={t('modbus.manager.readRangeHint')}
            onClick={onRead}
            primary
          />
        </div>
      )}
    </div>
  )
}

function EmptyChoice({
  icon,
  title,
  description,
  onClick,
  primary,
}: {
  icon: ReactNode
  title: string
  description: string
  onClick: () => void
  primary?: boolean
}) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onClick}
      className="h-auto flex-col items-start gap-2 p-4 text-left whitespace-normal hover:border-primary/50 hover:bg-primary/5"
    >
      <span
        className={cn(
          'flex size-9 items-center justify-center rounded-xl',
          primary ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground',
        )}
      >
        {icon}
      </span>
      <span className="text-sm font-semibold text-foreground">{title}</span>
      <span className="text-xs leading-relaxed font-normal text-muted-foreground">{description}</span>
    </Button>
  )
}
