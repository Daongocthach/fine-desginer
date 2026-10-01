import { BellRing, CheckCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'

/** Placeholder until the server offers alarms; no simulated alarms are shown. */
export function ProjectAlarmsTab() {
  const { t } = useTranslation()
  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex h-12 items-center justify-between border-b border-border bg-muted/30 px-3.5">
        <div className="flex items-center gap-2">
          <BellRing size={15} className="text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <h2 className="text-xs font-semibold">{t('designer.alarmsTab.title')}</h2>
        </div>
        <Button size="sm" variant="outline" disabled className="h-7 gap-1 px-2 text-[11px]">
          <CheckCheck size={12} aria-hidden="true" />
          {t('designer.alarmsTab.acknowledgeAll')}
        </Button>
      </div>
      <div className="grid min-h-0 flex-1 place-items-center p-6 text-center">
        <div className="max-w-xs rounded-md border border-dashed border-border p-5">
          <BellRing className="mx-auto mb-3 text-muted-foreground" size={24} aria-hidden="true" />
          <p className="text-sm font-medium">{t('designer.alarmsTab.unsupportedTitle')}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t('designer.alarmsTab.unsupportedDescription')}</p>
        </div>
      </div>
    </div>
  )
}
