export function isValidDatabaseHost(raw: string): boolean {
  if (typeof raw !== 'string') {
    return false
  }
  const host = raw.trim()
  if (host.length < 1 || host.length > 253) {
    return false
  }

  // Reject whitespace, protocol, path, port delimiter with colon, credentials, brackets, percent, etc.
  if (/[\s/\\?#@%[\]]/.test(host)) {
    return false
  }

  if (host.includes(':')) {
    // IPv6 check
    if (!/^[0-9A-Fa-f:.]+$/.test(host)) {
      return false
    }
    try {
      const parsed = new URL('http://[' + host + ']')
      return parsed.hostname.toLowerCase() === host.toLowerCase()
    } catch {
      return false
    }
  }

  // Pure digits and dots -> IPv4
  if (/^[0-9.]+$/.test(host)) {
    const parts = host.split('.')
    if (parts.length !== 4) return false
    for (const part of parts) {
      if (part.length === 0 || part.length > 3) return false
      if (part.length > 1 && part.startsWith('0')) return false
      const num = Number(part)
      if (!Number.isInteger(num) || num < 0 || num > 255) return false
    }
    return true
  }

  // Hostname validation
  const labels = host.split('.')
  for (const label of labels) {
    if (label.length < 1 || label.length > 63) {
      return false
    }
    if (!/^[A-Za-z0-9_-]+$/.test(label)) {
      return false
    }
    if (label.startsWith('-') || label.endsWith('-')) {
      return false
    }
  }

  return true
}
