import { DARK_SCHEME_QUERY } from '@/providers/theme/themeStore'
import type {
  BrandVersion,
  DeviceDetails,
  DeviceInfo,
  DeviceType,
  LiveDeviceInfo,
  NamedVersion,
  StaticDeviceInfo,
  UserAgentInfo,
} from '../types/device-info.types'

/*
 * A web app can only read what the browser exposes. Hardware serial numbers, MAC
 * addresses or the exact RAM size are never available, and several values below
 * exist only in Chromium browsers, so every reader tolerates missing APIs.
 */

interface HighEntropyValues {
  architecture: string
  bitness: string
  model: string
  platformVersion: string
  fullVersionList: BrandVersion[]
}

interface UserAgentData {
  getHighEntropyValues?: (hints: string[]) => Promise<Partial<HighEntropyValues>>
}

interface NetworkInformation extends EventTarget {
  type?: string
  effectiveType?: string
  downlink?: number
  rtt?: number
}

/** Navigator APIs missing from the TypeScript DOM library because only some browsers ship them. */
interface ExtendedNavigator extends Navigator {
  userAgentData?: UserAgentData
  deviceMemory?: number
  connection?: NetworkInformation
}

const HIGH_ENTROPY_HINTS = ['architecture', 'bitness', 'model', 'platformVersion', 'fullVersionList']

const WINDOWS_NT_VERSIONS: Record<string, string> = { '10.0': '10/11', '6.3': '8.1', '6.2': '8', '6.1': '7' }

/** Order matters: Chromium-based browsers also say `Chrome/`, and Chrome also says `Safari/`. */
const BROWSER_PATTERNS: Array<[name: string, pattern: RegExp]> = [
  ['Edge', /Edg(?:e|A|iOS)?\/([\d.]+)/],
  ['Opera', /(?:OPR|OPiOS)\/([\d.]+)/],
  ['Samsung Internet', /SamsungBrowser\/([\d.]+)/],
  ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/],
  ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/],
  ['Safari', /Version\/([\d.]+).*Safari\//],
]

const BRAND_NAMES: Record<string, string> = { 'Google Chrome': 'Chrome', 'Microsoft Edge': 'Edge' }

const GREASE_BRAND = /Not.?A.?Brand/i

function extendedNavigator(): ExtendedNavigator | null {
  return typeof navigator === 'undefined' ? null : (navigator as ExtendedNavigator)
}

/** `141.0.0.0` → `141`, `10_15_7` → `10.15.7`. */
export function shortVersion(version: string | undefined): string | undefined {
  if (!version) return undefined
  return version.replace(/_/g, '.').replace(/(\.0)+$/, '') || undefined
}

/** Safari's own version. On iOS it matches the system release, even where the OS token is frozen. */
function safariVersion(userAgent: string): string | undefined {
  return /Version\/(\d+(?:\.\d+)*)/.exec(userAgent)?.[1]
}

function parseOs(userAgent: string, maxTouchPoints: number): NamedVersion | null {
  const windows = /Windows NT (\d+\.\d+)/.exec(userAgent)
  if (windows) return { name: 'Windows', version: WINDOWS_NT_VERSIONS[windows[1]] }

  const android = /Android (\d+(?:\.\d+)*)/.exec(userAgent)
  if (android) return { name: 'Android', version: shortVersion(android[1]) }

  // Safari on iOS 26+ freezes the OS token (e.g. `18_6`) but keeps an accurate `Version/` token.
  const ios = /(iPhone|iPad|iPod)[^)]*? OS (\d+(?:_\d+)*)/.exec(userAgent)
  if (ios)
    return { name: ios[1] === 'iPad' ? 'iPadOS' : 'iOS', version: shortVersion(safariVersion(userAgent) ?? ios[2]) }

  if (/CrOS/.test(userAgent)) return { name: 'ChromeOS' }

  const mac = /Mac OS X (\d+(?:[._]\d+)*)/.exec(userAgent)
  if (mac) {
    // iPads request the desktop site and report a Mac with a touch screen.
    if (maxTouchPoints > 1) return { name: 'iPadOS', version: shortVersion(safariVersion(userAgent)) }
    const version = shortVersion(mac[1])
    // Browsers freeze macOS at 10.15(.7), which says nothing about the installed release.
    return { name: 'macOS', version: version?.startsWith('10.15') ? undefined : version }
  }

  if (/Linux/.test(userAgent)) return { name: 'Linux' }
  return null
}

function parseBrowser(userAgent: string): NamedVersion | null {
  for (const [name, pattern] of BROWSER_PATTERNS) {
    const match = pattern.exec(userAgent)
    if (match) return { name, version: shortVersion(match[1]) }
  }
  return null
}

function parseEngine(userAgent: string, os: NamedVersion | null): string | null {
  // Every browser on iOS and iPadOS is built on WebKit.
  if (os?.name === 'iOS' || os?.name === 'iPadOS') return 'WebKit'
  if (/Firefox\//.test(userAgent)) return 'Gecko'
  if (/(?:Chrome|Chromium|Edg|OPR)\//.test(userAgent)) return 'Blink'
  if (/AppleWebKit\//.test(userAgent)) return 'WebKit'
  return null
}

function parseDeviceType(userAgent: string, maxTouchPoints: number): DeviceType {
  if (/iPad|Tablet|PlayBook|Silk/i.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) {
    return 'tablet'
  }
  if (/Android/.test(userAgent)) return /Mobile/.test(userAgent) ? 'mobile' : 'tablet'
  if (/Mobi|iPhone|iPod/i.test(userAgent)) return 'mobile'
  return 'desktop'
}

export function parseUserAgent(userAgent: string, maxTouchPoints = 0): UserAgentInfo {
  const os = parseOs(userAgent, maxTouchPoints)
  return {
    os,
    browser: parseBrowser(userAgent),
    engine: parseEngine(userAgent, os),
    deviceType: parseDeviceType(userAgent, maxTouchPoints),
  }
}

/** Uses the precise system version from client hints when the user agent string hides it. */
export function refineOs(os: NamedVersion | null, platformVersion: string | null | undefined): NamedVersion | null {
  if (!os || !platformVersion) return os
  if (os.name === 'Windows') {
    // Client hints report 13 or later on Windows 11, and 1 to 10 on Windows 10.
    const major = Number.parseInt(platformVersion, 10)
    if (major >= 13) return { name: os.name, version: '11' }
    if (major > 0) return { name: os.name, version: '10' }
    return os
  }
  if (os.name === 'macOS' || os.name === 'Android' || os.name === 'ChromeOS') {
    return { name: os.name, version: shortVersion(platformVersion) ?? os.version }
  }
  return os
}

/** Names the real Chromium-based browser (Brave, Opera…) and its full version from client hints. */
export function refineBrowser(browser: NamedVersion | null, brands: BrandVersion[] | undefined): NamedVersion | null {
  const brand = brands?.find((item) => !GREASE_BRAND.test(item.brand) && item.brand !== 'Chromium')
  if (!brand) return browser
  return { name: BRAND_NAMES[brand.brand] ?? brand.brand, version: brand.version }
}

/** `ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)` → `Apple M1 Pro`. */
export function formatGpuRenderer(renderer: string): string {
  const raw = renderer.trim()
  const angle = /^ANGLE \((.*)\)$/.exec(raw)
  if (!angle) return raw
  const parts = angle[1].split(', ')
  const name = (parts[1] ?? parts[0])
    .replace(/^ANGLE Metal Renderer: /, '')
    .replace(/\s*\(0x[\da-f]+\)/gi, '')
    .replace(/\s+Direct3D.*$/i, '')
    .trim()
  return name || raw
}

function formatArchitecture(architecture: string | undefined, bitness: string | undefined): string | null {
  const parts = [architecture === 'arm' ? 'ARM' : architecture, bitness ? `${bitness}-bit` : '']
  return parts.filter(Boolean).join(' · ') || null
}

function readGpuRenderer(): string | null {
  try {
    const gl = document.createElement('canvas').getContext('webgl')
    if (!gl) return null
    let renderer: unknown = gl.getParameter(gl.RENDERER)
    // Chromium and Safari mask the renderer as "WebKit WebGL" unless the debug extension is asked.
    if (!renderer || renderer === 'WebKit WebGL' || renderer === 'Mozilla') {
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
      if (debugInfo) renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return typeof renderer === 'string' && renderer.trim() ? formatGpuRenderer(renderer) : null
  } catch {
    return null
  }
}

/** Reads the GPU and, in Chromium browsers, high-entropy client hints. */
export async function readDeviceDetails(): Promise<DeviceDetails> {
  const gpu = readGpuRenderer()
  const userAgentData = extendedNavigator()?.userAgentData
  let hints: Partial<HighEntropyValues> = {}
  if (typeof userAgentData?.getHighEntropyValues === 'function') {
    try {
      hints = await userAgentData.getHighEntropyValues(HIGH_ENTROPY_HINTS)
    } catch {
      // Blocked by a permissions policy: keep what the user agent string says.
    }
  }
  return {
    gpu,
    architecture: hints.architecture || null,
    bitness: hints.bitness || null,
    model: hints.model || null,
    platformVersion: hints.platformVersion || null,
    fullVersionList: Array.isArray(hints.fullVersionList) ? hints.fullVersionList : [],
  }
}

function readTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null
  } catch {
    return null
  }
}

export function readStaticDeviceInfo(): StaticDeviceInfo {
  const nav = extendedNavigator()
  const userAgent = nav?.userAgent ?? ''
  const maxTouchPoints = nav?.maxTouchPoints ?? 0
  const languages = nav?.languages?.length ? [...nav.languages] : nav?.language ? [nav.language] : []

  return {
    ...parseUserAgent(userAgent, maxTouchPoints),
    userAgent,
    cpuThreads: nav?.hardwareConcurrency || null,
    memoryGb: typeof nav?.deviceMemory === 'number' && nav.deviceMemory > 0 ? nav.deviceMemory : null,
    maxTouchPoints,
    languages,
    timeZone: readTimeZone(),
    utcOffsetMinutes: -new Date().getTimezoneOffset(),
    cookiesEnabled: nav?.cookieEnabled ?? false,
    secureContext: typeof window !== 'undefined' && window.isSecureContext,
  }
}

function readLiveDeviceInfo(): LiveDeviceInfo {
  const connection = extendedNavigator()?.connection
  const screenWidth = window.screen?.width ?? 0
  const screenHeight = window.screen?.height ?? 0
  const orientationType = window.screen?.orientation?.type
  const portrait = orientationType ? orientationType.startsWith('portrait') : screenHeight > screenWidth

  return {
    screenWidth,
    screenHeight,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    pixelRatio: Math.round((window.devicePixelRatio || 1) * 100) / 100,
    colorDepth: window.screen?.colorDepth || null,
    orientation: portrait ? 'portrait' : 'landscape',
    prefersDark: typeof window.matchMedia === 'function' && window.matchMedia(DARK_SCHEME_QUERY).matches,
    online: navigator.onLine,
    connectionType: connection?.type ?? null,
    effectiveType: connection?.effectiveType ?? null,
    downlinkMbps: typeof connection?.downlink === 'number' ? connection.downlink : null,
    rttMs: typeof connection?.rtt === 'number' ? connection.rtt : null,
  }
}

let liveSnapshot: LiveDeviceInfo | null = null
let liveSnapshotKey = ''

/** Snapshot for `useSyncExternalStore`: the same object until one of the values changes. */
export function getLiveDeviceSnapshot(): LiveDeviceInfo {
  const next = readLiveDeviceInfo()
  const key = JSON.stringify(next)
  if (!liveSnapshot || key !== liveSnapshotKey) {
    liveSnapshot = next
    liveSnapshotKey = key
  }
  return liveSnapshot
}

/** Calls `onChange` when the window, screen orientation, color scheme or network changes. */
export function subscribeLiveDeviceInfo(onChange: () => void): () => void {
  const connection = extendedNavigator()?.connection
  const orientation = window.screen?.orientation
  const colorScheme = typeof window.matchMedia === 'function' ? window.matchMedia(DARK_SCHEME_QUERY) : null

  window.addEventListener('resize', onChange)
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  orientation?.addEventListener('change', onChange)
  connection?.addEventListener('change', onChange)
  colorScheme?.addEventListener('change', onChange)

  return () => {
    window.removeEventListener('resize', onChange)
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
    orientation?.removeEventListener('change', onChange)
    connection?.removeEventListener('change', onChange)
    colorScheme?.removeEventListener('change', onChange)
  }
}

export function mergeDeviceInfo(
  base: StaticDeviceInfo,
  live: LiveDeviceInfo,
  details: DeviceDetails | undefined,
  detailsLoading: boolean,
): DeviceInfo {
  return {
    ...base,
    ...live,
    os: refineOs(base.os, details?.platformVersion),
    browser: refineBrowser(base.browser, details?.fullVersionList),
    gpu: details?.gpu ?? null,
    architecture: formatArchitecture(details?.architecture ?? undefined, details?.bitness ?? undefined),
    model: details?.model ?? null,
    detailsLoading,
  }
}

/** True on macOS, iOS and iPadOS, where shortcuts use ⌘ instead of Ctrl. */
export function isApplePlatform(): boolean {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.userAgent)
}

export function formatNamedVersion(value: NamedVersion | null): string {
  return value ? [value.name, value.version].filter(Boolean).join(' ') : ''
}

/** Short description such as `macOS · Chrome 141`. */
export function formatDeviceSummary(info: Pick<UserAgentInfo, 'os' | 'browser'>): string {
  return [formatNamedVersion(info.os), formatNamedVersion(info.browser)].filter(Boolean).join(' · ')
}

/** `420` → `UTC+07:00`. */
export function formatUtcOffset(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+'
  const absolute = Math.abs(minutes)
  const hours = String(Math.floor(absolute / 60)).padStart(2, '0')
  return `UTC${sign}${hours}:${String(absolute % 60).padStart(2, '0')}`
}
