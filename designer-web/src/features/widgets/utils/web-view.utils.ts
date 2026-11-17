/** HTML widget sources: an HTML template (default) or a web page shown in a frame. */
export const HTML_SOURCES = ['template', 'url'] as const
export type HtmlSource = (typeof HTML_SOURCES)[number]

export function htmlSourceOf(config: Record<string, unknown> | undefined): HtmlSource {
  return config?.source === 'url' ? 'url' : 'template'
}

/** Sandbox of the web view frame; scripts can be switched off with `allowScripts: false`. */
export function webViewSandbox(allowScripts: unknown): string {
  return allowScripts === false ? 'allow-same-origin allow-forms' : 'allow-scripts allow-same-origin allow-forms'
}

/** The http(s) URL to load, or undefined (empty, relative, `javascript:`, `data:`, …). */
export function safeWebViewUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  if (!text) return undefined
  try {
    const url = new URL(text)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : undefined
  } catch {
    return undefined
  }
}

/** Most pages a web view keeps loaded at once (`keepUrls`). */
export const MAX_KEPT_PAGES = 12

/** The safe, distinct URLs of `keepUrls` (a script-set list), at most MAX_KEPT_PAGES; undefined when it is not a list. */
export function keptWebViewUrls(keepUrls: unknown): string[] | undefined {
  if (!Array.isArray(keepUrls)) return undefined
  const urls = keepUrls.map(safeWebViewUrl).filter((url): url is string => !!url)
  return [...new Set(urls)].slice(0, MAX_KEPT_PAGES)
}

/**
 * Frames to mount, in a stable order: the previous order minus the pages no longer
 * wanted, then the new ones at the end. Moving an iframe in the DOM reloads it, so a
 * mounted page never changes place.
 */
export function nextMountedUrls(previous: readonly string[], wanted: readonly string[]): string[] {
  const keep = new Set(wanted)
  const next = previous.filter((url) => keep.has(url))
  for (const url of wanted) if (!next.includes(url)) next.push(url)
  return next
}

/** `url` with the runtime language as its `lang` parameter (project runtimes read it); unchanged without a locale. */
export function withLocaleParam(url: string, locale: string | undefined): string {
  if (!locale) return url
  try {
    const next = new URL(url)
    next.searchParams.set('lang', locale)
    return next.href
  } catch {
    return url
  }
}
