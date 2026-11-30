/** 0–4: one point each for 8+ characters, mixed case, a digit and a symbol. */
export function scorePassword(password: string): number {
  if (!password) return 0
  return [
    password.length >= 8,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length
}
