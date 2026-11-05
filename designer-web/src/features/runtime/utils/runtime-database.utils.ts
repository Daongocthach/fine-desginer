export const IDENTIFIER_REGEX = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/
export const SQLITE_PREFIX_REGEX = /^sqlite_/i
export const SECRET_COLUMN_REGEX = /(^|_)hash$/i

export function isValidIdentifier(name: string): boolean {
  if (!name || name.length > 64) return false
  if (SQLITE_PREFIX_REGEX.test(name)) return false
  return IDENTIFIER_REGEX.test(name)
}

export function isSecretColumn(name: string): boolean {
  return SECRET_COLUMN_REGEX.test(name)
}
