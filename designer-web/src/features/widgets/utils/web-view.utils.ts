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
