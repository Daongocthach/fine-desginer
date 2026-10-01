import { Copy, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import { DeviceInfoSectionCard, UserAgentCard } from '@/features/settings/components/device/DeviceInfoCards'
import { DeviceSummaryCard } from '@/features/settings/components/device/DeviceSummaryCard'
import { SettingsSubpageLayout } from '@/features/settings/components/SettingsSubpageLayout'
import { useDeviceReport } from '@/features/settings/hooks/useDeviceInfo'
import { copyText } from '@/features/settings/utils/clipboard'

/** What the browser reveals about the device running the app, with a copyable report for support. */
export default function DeviceInfoPage() {
  const { t } = useTranslation()
  const { info, sections, createReport } = useDeviceReport()

  const copyReport = async () => {
    if (await copyText(createReport())) toast.success(t('settings.deviceInfo.copied'))
    else toast.error(t('settings.deviceInfo.copyFailed'))
  }

  return (
    <SettingsSubpageLayout
      title={t('settings.deviceInfo.title')}
      subtitle={t('settings.deviceInfo.subtitle')}
      actions={
        <Button type="button" size="sm" onClick={() => void copyReport()}>
          <Copy size={14} aria-hidden="true" /> {t('settings.deviceInfo.copy')}
        </Button>
      }
    >
      <div className="w-full max-w-5xl space-y-5">
        <DeviceSummaryCard info={info} />

        <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
          {sections.map((section) => (
            <DeviceInfoSectionCard key={section.id} section={section} />
          ))}
          <UserAgentCard userAgent={info.userAgent} />
        </div>

        <div className="flex gap-3 rounded-2xl border border-border bg-muted/40 p-4 text-xs leading-5 text-muted-foreground">
          <ShieldCheck size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-500" />
          <p>
            {t('settings.deviceInfo.privacyNote')} {t('settings.deviceInfo.limitsNote')}
          </p>
        </div>
      </div>
    </SettingsSubpageLayout>
  )
}
