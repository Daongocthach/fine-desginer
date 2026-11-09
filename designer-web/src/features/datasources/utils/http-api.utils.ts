export function parseHttpHeaders(text: string): Record<string, string> {
  const headers: Record<string, string> = Object.create(null) as Record<string, string>
  for (const line of text.split('\n').filter((value) => value.trim())) {
    const separator = line.indexOf(':')
    const key = line.slice(0, separator).trim()
    const value = line.slice(separator + 1).trim()
    if (separator < 1 || !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(key) || /[\r\n\0]/.test(value))
      throw new Error('headers')
    headers[key] = value
  }
  if (Object.keys(headers).length > 20) throw new Error('headers')
  return headers
}
export function validHttpUrl(value: string) {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol)
  } catch {
    return false
  }
}
