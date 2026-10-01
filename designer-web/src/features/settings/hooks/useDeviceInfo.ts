import { useState, useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { APP_NAME, APP_VERSION } from '@/constants/app.constants'
import { SUPPORTED_LANGUAGES } from '@/i18n/config'
import { selectResolvedTheme, useThemeStore } from '@/providers/theme'
import { settingsKeys } from '../settings.keys'
import {
  formatDeviceSummary,
  getLiveDeviceSnapshot,
  mergeDeviceInfo,
  parseUserAgent,
  readDeviceDetails,
  readStaticDeviceInfo,
  subscribeLiveDeviceInfo,
} from '../utils/device-info.utils'
import { buildDeviceSections, formatDeviceReport } from '../utils/device-report'

/**
 * What the browser reveals about the device running the app. Window, screen and
 * network values update on their own; GPU and client hints are read once.
 */
export function useDeviceInfo() {
  const [base] = useState(readStaticDeviceInfo)
  const live = useSyncExternalStore(subscribeLiveDeviceInfo, getLiveDeviceSnapshot)
  const details = useQuery({
    queryKey: settingsKeys.deviceDetails(),
    queryFn: readDeviceDetails,
    staleTime: Infinity,
    retry: false,
  })
  return mergeDeviceInfo(base, live, details.data, details.isPending)
}

/** Device information grouped for display, plus a plain-text report of it for support requests. */
export function useDeviceReport() {
  const { t, i18n } = useTranslation()
  const info = useDeviceInfo()
  const theme = useThemeStore(selectResolvedTheme)
  const language = SUPPORTED_LANGUAGES.find((lang) => i18n.language?.startsWith(lang.code)) ?? SUPPORTED_LANGUAGES[0]
  const sections = buildDeviceSections(
    info,
    { version: APP_VERSION, language: language.label, theme: t(`settings.deviceInfo.values.${theme}`) },
    t,
  )

  /** Report without a timestamp, safe to show while rendering. */
  const preview = formatDeviceReport(sections, { userAgent: info.userAgent, t })

  /** Report headed by the app version and the current time; call it from event handlers. */
  const createReport = () =>
    formatDeviceReport(sections, {
      heading: `${APP_NAME} ${APP_VERSION} · ${t('settings.deviceInfo.title')} · ${new Date().toLocaleString(i18n.language)}`,
      userAgent: info.userAgent,
      t,
    })

  return { info, sections, preview, createReport }
}

/** Short description of the current device, e.g. `macOS · Chrome 141`. */
export function useDeviceSummary(): string {
  const [summary] = useState(() =>
    typeof navigator === 'undefined'
      ? ''
      : formatDeviceSummary(parseUserAgent(navigator.userAgent, navigator.maxTouchPoints)),
  )
  return summary
}
