export function widgetText(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback
}

export function widgetNumber(value: unknown, fallback: number) {
  return typeof value === 'number' ? value : fallback
}
