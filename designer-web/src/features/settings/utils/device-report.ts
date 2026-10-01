import type { TFunction } from 'i18next'
import type { DeviceInfo } from '../types/device-info.types'
import { formatNamedVersion, formatUtcOffset } from './device-info.utils'

export type DeviceSectionId = 'system' | 'display' | 'browser' | 'network' | 'app'

export interface DeviceInfoRow {
  id: string
  label: string
  /** Null when the browser does not provide the value. */
  value: string | null
  /** The value is still being read. */
  pending: boolean
}

export interface DeviceInfoSection {
  id: DeviceSectionId
  title: string
  rows: DeviceInfoRow[]
}

export interface AppContextInfo {
  version: string
  language: string
  theme: string
}

const KEY = 'settings.deviceInfo'

/** Device information grouped and labelled in the current UI language. */
export function buildDeviceSections(info: DeviceInfo, app: AppContextInfo, t: TFunction): DeviceInfoSection[] {
  const row = (id: string, value: string | null | undefined, pending = false): DeviceInfoRow => ({
    id,
    label: t(`${KEY}.fields.${id}`),
    value: value || null,
    pending: pending && !value,
  })
  const yesNo = (value: boolean) => t(`${KEY}.values.${value ? 'yes' : 'no'}`)
  const size = (width: number, height: number) => `${width} × ${height}`
  const timeZoneOffset = formatUtcOffset(info.utcOffsetMinutes)

  return [
    {
      id: 'system',
      title: t(`${KEY}.sections.system`),
      rows: [
        row('os', formatNamedVersion(info.os)),
        row('deviceType', t(`${KEY}.deviceTypes.${info.deviceType}`)),
        ...(info.model ? [row('model', info.model)] : []),
        row('architecture', info.architecture, info.detailsLoading),
        row('cpu', info.cpuThreads ? t(`${KEY}.values.cpuThreads`, { count: info.cpuThreads }) : null),
        row('memory', info.memoryGb ? t(`${KEY}.values.memory`, { value: info.memoryGb }) : null),
        row('gpu', info.gpu, info.detailsLoading),
        row(
          'touch',
          info.maxTouchPoints > 0 ? t(`${KEY}.values.touchPoints`, { count: info.maxTouchPoints }) : yesNo(false),
        ),
      ],
    },
    {
      id: 'display',
      title: t(`${KEY}.sections.display`),
      rows: [
        row('screen', size(info.screenWidth, info.screenHeight)),
        row(
          'physicalScreen',
          size(Math.round(info.screenWidth * info.pixelRatio), Math.round(info.screenHeight * info.pixelRatio)),
        ),
        row('viewport', size(info.viewportWidth, info.viewportHeight)),
        row('pixelRatio', `${info.pixelRatio}x`),
        row('colorDepth', info.colorDepth ? t(`${KEY}.values.colorDepth`, { bits: info.colorDepth }) : null),
        row('orientation', t(`${KEY}.values.${info.orientation}`)),
        row('colorScheme', t(`${KEY}.values.${info.prefersDark ? 'dark' : 'light'}`)),
      ],
    },
    {
      id: 'browser',
      title: t(`${KEY}.sections.browser`),
      rows: [
        row('browser', formatNamedVersion(info.browser)),
        row('engine', info.engine),
        row('languages', info.languages.join(', ')),
        row('timeZone', info.timeZone ? `${info.timeZone} (${timeZoneOffset})` : timeZoneOffset),
        row('cookies', t(`${KEY}.values.${info.cookiesEnabled ? 'enabled' : 'disabled'}`)),
        row('secureContext', yesNo(info.secureContext)),
      ],
    },
    {
      id: 'network',
      title: t(`${KEY}.sections.network`),
      rows: [
        row('status', t(`${KEY}.values.${info.online ? 'online' : 'offline'}`)),
        ...(info.connectionType
          ? [
              row(
                'connectionType',
                t(`${KEY}.connectionTypes.${info.connectionType}`, { defaultValue: info.connectionType }),
              ),
            ]
          : []),
        row('effectiveType', info.effectiveType?.toUpperCase()),
        row('downlink', info.downlinkMbps !== null ? t(`${KEY}.values.downlink`, { value: info.downlinkMbps }) : null),
        row('rtt', info.rttMs !== null ? t(`${KEY}.values.rtt`, { value: info.rttMs }) : null),
      ],
    },
    {
      id: 'app',
      title: t(`${KEY}.sections.app`),
      rows: [row('appVersion', app.version), row('uiLanguage', app.language), row('theme', app.theme)],
    },
  ]
}

/** Plain-text report for support requests: one `Label: value` line per row. */
export function formatDeviceReport(
  sections: DeviceInfoSection[],
  { heading, userAgent, t }: { heading?: string; userAgent: string; t: TFunction },
): string {
  const unavailable = t(`${KEY}.unavailable`)
  const blocks = sections.map((section) =>
    [`[${section.title}]`, ...section.rows.map((item) => `${item.label}: ${item.value ?? unavailable}`)].join('\n'),
  )
  return [heading, ...blocks, `${t(`${KEY}.fields.userAgent`)}: ${userAgent}`].filter(Boolean).join('\n\n')
}
