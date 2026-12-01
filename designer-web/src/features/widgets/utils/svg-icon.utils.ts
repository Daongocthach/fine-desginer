/**
 * SVG code icons of the ICON widget (`iconSet: 'svg'`).
 *
 * The code is stored in the widget config and drawn as an `<img>` data URL, so
 * the browser never runs scripts or loads external resources from it. It is
 * also cleaned (no scripts, event handlers, foreignObject, SMIL or external
 * links) before use, which keeps saved documents free of active content.
 * `currentColor` in the code is replaced by the widget color.
 */

import { appendSvgDomGradient, isGradientPaint, parseGradientPaint } from '@/common/utils/color-paint.utils'

const SVG_NS = 'http://www.w3.org/2000/svg'

/** Maximum length of the SVG code of one icon (characters). */
export const SVG_ICON_MAX_LENGTH = 20_000

export const DEFAULT_SVG_ICON_COLOR = '#2563eb'

export type SvgIconError = 'empty' | 'tooLarge' | 'invalid' | 'notSvg'

export type SvgIconResult = { ok: true; svg: string } | { ok: false; error: SvgIconError }

const BLOCKED_ELEMENTS = new Set([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'animate',
  'animatemotion',
  'animatetransform',
  'animatecolor',
  'set',
  'discard',
  'handler',
  'listener',
])

const LINK_ATTRIBUTES = new Set(['href', 'xlink:href', 'src'])

function parseSvg(code: string): Document | null {
  try {
    const document = new DOMParser().parseFromString(code, 'image/svg+xml')
    return document.getElementsByTagName('parsererror').length > 0 ? null : document
  } catch {
    return null
  }
}

function cleanElement(element: Element) {
  for (const child of [...element.children]) {
    if (child.namespaceURI !== SVG_NS || BLOCKED_ELEMENTS.has(child.localName.toLowerCase())) child.remove()
    else cleanElement(child)
  }
  for (const attribute of [...element.attributes]) {
    const name = attribute.name.toLowerCase()
    const value = attribute.value.trim().toLowerCase()
    const unsafe =
      name.startsWith('on') ||
      (LINK_ATTRIBUTES.has(name) && !value.startsWith('#')) ||
      /(?:java|vb)script:|data:text\/html/.test(value.replace(/\s+/g, ''))
    if (unsafe) element.removeAttribute(attribute.name)
  }
}

/** Removes active content (scripts, handlers, external links, SMIL) from a parsed SVG element, in place. */
export function cleanSvgElement(element: Element) {
  cleanElement(element)
}

/**
 * Validates and cleans SVG code. Accepts code without `xmlns` (added), and
 * adds a `viewBox` from `width`/`height` when missing so the icon scales.
 */
export function sanitizeSvgIcon(code: unknown): SvgIconResult {
  if (typeof code !== 'string' || !code.trim()) return { ok: false, error: 'empty' }
  const source = code.trim()
  if (source.length > SVG_ICON_MAX_LENGTH) return { ok: false, error: 'tooLarge' }
  // Entity declarations are not needed by icons and allow entity-expansion attacks.
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) return { ok: false, error: 'invalid' }

  let document = parseSvg(source)
  if (!document) return { ok: false, error: 'invalid' }
  let root = document.documentElement
  if (root.localName !== 'svg') return { ok: false, error: 'notSvg' }
  if (root.namespaceURI !== SVG_NS) {
    // Pasted without xmlns: parse again in the SVG namespace.
    document = parseSvg(source.replace(/<svg\b/i, `<svg xmlns="${SVG_NS}"`))
    if (!document) return { ok: false, error: 'invalid' }
    root = document.documentElement
    if (root.localName !== 'svg' || root.namespaceURI !== SVG_NS) return { ok: false, error: 'notSvg' }
  }

  cleanElement(root)
  if (!root.hasAttribute('viewBox')) {
    const width = Number.parseFloat(root.getAttribute('width') ?? '')
    const height = Number.parseFloat(root.getAttribute('height') ?? '')
    if (width > 0 && height > 0) root.setAttribute('viewBox', `0 0 ${width} ${height}`)
  }
  return { ok: true, svg: new XMLSerializer().serializeToString(root) }
}

const SAFE_COLOR = /^(?:#[0-9a-f]{3,8}|(?:rgb|hsl)a?\(\s*[-\d.%\s,/deg]+\)|[a-z]{3,20}|var\(--[a-z0-9-]+\))$/i

/** Widget color used in place of `currentColor` (default when unset or not a plain CSS color / gradient). */
export function svgIconColor(color: unknown): string {
  if (typeof color !== 'string') return DEFAULT_SVG_ICON_COLOR
  const trimmed = color.trim()
  if (isGradientPaint(trimmed) || SAFE_COLOR.test(trimmed)) return trimmed
  return DEFAULT_SVG_ICON_COLOR
}

/**
 * `<img>` URL of cleaned SVG code with `currentColor` set to `color` (solid or SVG gradient `<defs>`).
 * CSS variables cannot be resolved inside an image, so they fall back to the default color.
 */
export function svgIconDataUrl(svg: string, color: unknown): string {
  const resolved = svgIconColor(color)
  const gradient = parseGradientPaint(resolved)
  if (gradient) {
    const doc = parseSvg(svg)
    if (doc) {
      const root = doc.documentElement
      let defs = root.getElementsByTagName('defs')[0]
      if (!defs) {
        defs = doc.createElementNS(SVG_NS, 'defs')
        root.insertBefore(defs, root.firstChild)
      }
      const gradId = 'svg-icon-paint'
      appendSvgDomGradient(doc, defs, gradient, gradId)
      const serialized = new XMLSerializer().serializeToString(root).replace(/currentcolor/gi, `url(#${gradId})`)
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`
    }
  }
  const fill = resolved.startsWith('var(') ? DEFAULT_SVG_ICON_COLOR : resolved
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(/currentcolor/gi, fill))}`
}

/** Cleans the code and returns its data URL, or `undefined` when the code is not a usable SVG. */
export function svgIconUrl(code: unknown, color: unknown): string | undefined {
  const result = sanitizeSvgIcon(code)
  return result.ok ? svgIconDataUrl(result.svg, color) : undefined
}
