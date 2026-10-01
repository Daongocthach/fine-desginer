/** `[FINE Designer] Bug report: The screen does not save`. */
export function buildFeedbackSubject(appName: string, categoryLabel: string, subject: string): string {
  return `[${appName}] ${categoryLabel}: ${subject.trim()}`
}

interface FeedbackBodyInput {
  message: string
  /** `Label: value` lines describing the request (category, sender, app version…). */
  details: Array<[label: string, value: string]>
  deviceReport?: string
}

/** Plain-text body shared by the email and the copied text. */
export function buildFeedbackBody({ message, details, deviceReport }: FeedbackBodyInput): string {
  const lines = details.map(([label, value]) => `${label}: ${value}`)
  return [message.trim(), ['---', ...lines].join('\n'), deviceReport].filter(Boolean).join('\n\n')
}

/**
 * `mailto:` link with percent-encoded fields: spaces become `%20` (never `+`)
 * and line breaks CRLF, as RFC 6068 requires.
 */
export function buildMailtoUrl(recipient: string, subject: string, body: string): string {
  const encode = (value: string) => encodeURIComponent(value.replace(/\r?\n/g, '\r\n'))
  const to = encodeURIComponent(recipient).replace(/%40/g, '@')
  return `mailto:${to}?subject=${encode(subject)}&body=${encode(body)}`
}
