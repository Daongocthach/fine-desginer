import { useId, type ReactNode } from 'react'
import { AppWindow, Cpu, Fingerprint, Globe, MonitorSmartphone, Wifi, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card } from '@/common/components/ui/card'
import type { DeviceInfoSection, DeviceSectionId } from '../../utils/device-report'

const SECTION_ICONS: Record<DeviceSectionId, LucideIcon> = {
  system: Cpu,
  display: MonitorSmartphone,
  browser: Globe,
  network: Wifi,
  app: AppWindow,
}

function DeviceCard({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  const headingId = useId()
  return (
    <Card className="min-w-0 overflow-hidden">
      <section aria-labelledby={headingId}>
        <h2
          id={headingId}
          className="flex items-center gap-2 border-b border-border px-5 py-3.5 text-sm font-semibold text-foreground"
        >
          <Icon size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          {title}
        </h2>
        {children}
      </section>
    </Card>
  )
}

/** One group of device values as a label/value list. */
export function DeviceInfoSectionCard({ section }: { section: DeviceInfoSection }) {
  const { t } = useTranslation()

  return (
    <DeviceCard icon={SECTION_ICONS[section.id]} title={section.title}>
      <dl className="divide-y divide-border">
        {section.rows.map((row) => (
          <div
            key={row.id}
            className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-baseline gap-4 px-5 py-2.5 text-sm"
          >
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="break-words text-right font-medium tabular-nums text-foreground">
              {row.value ?? (
                <span className="font-normal text-muted-foreground">
                  {t(row.pending ? 'settings.deviceInfo.reading' : 'settings.deviceInfo.unavailable')}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </DeviceCard>
  )
}

/** The raw user agent string, which support teams often ask for. */
export function UserAgentCard({ userAgent }: { userAgent: string }) {
  const { t } = useTranslation()

  return (
    <DeviceCard icon={Fingerprint} title={t('settings.deviceInfo.fields.userAgent')}>
      <p className="break-all px-5 py-4 font-mono text-xs leading-5 text-foreground">
        {userAgent || t('settings.deviceInfo.unavailable')}
      </p>
    </DeviceCard>
  )
}
