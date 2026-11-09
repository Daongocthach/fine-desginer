/** Colour properties shared by widgets, SCADA zones and 3D parts/labels. */
export function isColorBindingProperty(property?: string): boolean {
  return Boolean(
    property && (/color/i.test(property) || /^(?:fill|stroke)$/i.test(property) || property === 'background'),
  )
}
