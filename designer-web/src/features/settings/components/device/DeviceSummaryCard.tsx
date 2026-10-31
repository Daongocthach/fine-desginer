import { Monitor, Smartphone, Tablet, Wifi, WifiOff, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Card } from '@/common/components/ui/card'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { DeviceInfo, DeviceType } from '../../types/device-info.types'
import { formatDeviceSummary } from '../../utils/device-info.utils'

const DEVICE_ICONS: Record<DeviceType, LucideIcon> = { desktop: Monitor, mobile: Smartphone, tablet: Tablet }

/** Headline of the device page: what the device is and whether it is online. */
export function DeviceSummaryCard({ info }: { info: DeviceInfo }) {
  const { t } = useTranslation()
  const Icon = DEVICE_ICONS[info.deviceType]
  const title = formatDeviceSummary(info) || t('settings.deviceInfo.unknownDevice')
  const details = [t(`settings.deviceInfo.deviceTypes.${info.deviceType}`), info.model, info.gpu]
    .filter(Boolean)
    .join(' · ')
  const screenLabel = t('settings.deviceInfo.fields.screen')

  return (
    <Card className="flex min-w-0 flex-col gap-4 p-5 sm:flex-row sm:items-center">
      <span
        aria-hidden="true"
        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
      >
        <Icon size={28} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t('settings.deviceInfo.currentDevice')}
        </p>
        <h2 className="mt-1 break-words text-lg font-bold text-foreground">{title}</h2>
        <p className="mt-0.5 break-words text-sm text-muted-foreground">{details}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Badge variant={info.online ? 'active' : 'offline'} shape="pill" size="lg">
          {info.online ? <Wifi size={13} aria-hidden="true" /> : <WifiOff size={13} aria-hidden="true" />}
          {t(`settings.deviceInfo.values.${info.online ? 'online' : 'offline'}`)}
        </Badge>
        <SimpleTooltip content={screenLabel}>
          <Badge variant="secondary" shape="pill" size="lg" className="tabular-nums">
            <span className="sr-only">{screenLabel}: </span>
            {info.screenWidth} × {info.screenHeight}
          </Badge>
        </SimpleTooltip>
      </div>
    </Card>
  )
}
