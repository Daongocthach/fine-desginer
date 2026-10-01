export type DeviceType = 'desktop' | 'mobile' | 'tablet'

export interface NamedVersion {
  name: string
  /** Missing when the browser hides it, e.g. macOS in the frozen user agent string. */
  version?: string
}

export interface BrandVersion {
  brand: string
  version: string
}

/** What the user agent string reveals on its own. */
export interface UserAgentInfo {
  os: NamedVersion | null
  browser: NamedVersion | null
  engine: string | null
  deviceType: DeviceType
}

/** Values that stay the same while the page is open. */
export interface StaticDeviceInfo extends UserAgentInfo {
  userAgent: string
  cpuThreads: number | null
  /** Approximate RAM in GB (Device Memory API, Chromium browsers over HTTPS only). */
  memoryGb: number | null
  maxTouchPoints: number
  languages: string[]
  timeZone: string | null
  /** Minutes ahead of UTC, e.g. 420 for UTC+07:00. */
  utcOffsetMinutes: number
  cookiesEnabled: boolean
  secureContext: boolean
}

/** Values that follow window, screen and network events. */
export interface LiveDeviceInfo {
  screenWidth: number
  screenHeight: number
  viewportWidth: number
  viewportHeight: number
  pixelRatio: number
  colorDepth: number | null
  orientation: 'portrait' | 'landscape'
  prefersDark: boolean
  online: boolean
  /** Physical link such as `wifi` or `ethernet` (Network Information API, mostly Android and ChromeOS). */
  connectionType: string | null
  /** Estimated quality such as `4g` (Network Information API, Chromium browsers). */
  effectiveType: string | null
  downlinkMbps: number | null
  rttMs: number | null
}

/** Values that browsers only expose asynchronously. */
export interface DeviceDetails {
  /** Graphics renderer reported by WebGL. */
  gpu: string | null
  /** User-Agent Client Hints, available in Chromium browsers. */
  architecture: string | null
  bitness: string | null
  model: string | null
  platformVersion: string | null
  fullVersionList: BrandVersion[]
}

export interface DeviceInfo extends StaticDeviceInfo, LiveDeviceInfo {
  gpu: string | null
  /** CPU architecture and bitness, e.g. `ARM · 64-bit`. */
  architecture: string | null
  model: string | null
  /** True while the asynchronous details are still being read. */
  detailsLoading: boolean
}
