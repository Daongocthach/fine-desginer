import type { WidgetConfig } from '@/features/widgets/types'

/** Same limits as a project code asset (name 150, source 100 000 characters). */
export const INLINE_HTML_MAX_LENGTH = 100_000
export const INLINE_HTML_NAME_MAX_LENGTH = 150
export const DEFAULT_INLINE_HTML_NAME = 'file.html'

/** HTML written directly on the widget (`config.htmlSource`); empty when none. */
export function inlineHtmlOf(config: WidgetConfig): string {
  return typeof config.htmlSource === 'string' ? config.htmlSource : ''
}

/** Display name of the inline HTML file. */
export function inlineHtmlNameOf(config: WidgetConfig): string {
  const name = typeof config.htmlFileName === 'string' ? config.htmlFileName.trim() : ''
  return name || DEFAULT_INLINE_HTML_NAME
}

/** Short non-cryptographic hash (djb2) used to remount the sandbox when the source changes. */
export function sourceHash(source: string): string {
  let hash = 5381
  for (let index = 0; index < source.length; index += 1) hash = ((hash << 5) + hash + source.charCodeAt(index)) | 0
  return `${source.length}-${(hash >>> 0).toString(36)}`
}
