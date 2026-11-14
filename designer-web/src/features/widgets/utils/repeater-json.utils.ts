/** Pretty-print sample arrays without changing invalid text or the item values. */
export function formatRepeaterSample(value: string): string {
  try {
    const parsed: unknown = JSON.parse(value)
    return Array.isArray(parsed) ? JSON.stringify(parsed, null, 2) : value
  } catch {
    return value
  }
}
