/**
 * Recoloring and slicing of the bundled multi-color SCADA SVG symbols.
 *
 * The assets are trusted app files, but they still go through the same cleaning
 * as user SVG code. A symbol is never edited on disk or in a shared cache: every
 * instance gets its own serialized copy, drawn as an `<img>` data URL, so ids of
 * gradients, masks and clip paths cannot collide between instances (ids are also
 * prefixed per instance, which keeps the copy safe if it is ever inlined).
 *
 * Colors are changed per zone, not per color value:
 * - `primary`   main body (green housings, white pipe bodies); gradients that lay
 *               shading over the body are left alone, so depth is kept;
 * - `secondary` light/mid gray parts (flanges, bases, hubs);
 * - `outline`   dark lines (`stroke`) and dark line fills; faint strokes
 *               (opacity < 0.3, used as soft borders) are left alone.
 * Everything else (gradients, highlights, opacities, masks, clip paths) is kept.
 */
import { cleanSvgElement } from './svg-icon.utils'

const SVG_NS = 'http://www.w3.org/2000/svg'

export const SCADA_COLOR_ZONES = ['primary', 'secondary', 'outline', 'status'] as const
export type ScadaColorZone = (typeof SCADA_COLOR_ZONES)[number]
export type ScadaZoneColors = Partial<Record<ScadaColorZone, string>>

/** Widget config key that holds the color of each zone (also the binding property name). */
export const SCADA_ZONE_CONFIG_KEYS: Readonly<Record<ScadaColorZone, string>> = {
  primary: 'scadaColorPrimary',
  secondary: 'scadaColorSecondary',
  outline: 'scadaColorOutline',
  status: 'scadaColorStatus',
}

type PaintAttribute = 'fill' | 'stroke'

export interface ScadaPaintRef {
  attribute: PaintAttribute
  /** Normalized `#rrggbb` of the original paint. */
  color: string
}

export interface ScadaZoneInfo {
  zone: ScadaColorZone
  /** Most used original color of the zone (what "restore original" shows). */
  original: string
  paints: ScadaPaintRef[]
}

/** Elements whose paints are not drawn directly (definitions, masks, clip paths …). */
const NON_RENDERED = new Set([
  'defs',
  'mask',
  'clippath',
  'pattern',
  'marker',
  'symbol',
  'lineargradient',
  'radialgradient',
  'filter',
  'style',
  'title',
  'desc',
  'metadata',
])
/** Elements that are only kept while something references their id. */
const REFERENCED_ONLY = new Set([
  'lineargradient',
  'radialgradient',
  'pattern',
  'mask',
  'clippath',
  'filter',
  'marker',
  'symbol',
])

export function parseScadaSvg(text: string): SVGSVGElement | null {
  let document: Document
  try {
    document = new DOMParser().parseFromString(text, 'image/svg+xml')
  } catch {
    return null
  }
  if (document.getElementsByTagName('parsererror').length > 0) return null
  const root = document.documentElement
  if (root.localName !== 'svg' || root.namespaceURI !== SVG_NS) return null
  cleanSvgElement(root)
  removeHiddenElements(root)
  removeUnreferencedDefinitions(root)
  return root as unknown as SVGSVGElement
}

function isHidden(element: Element): boolean {
  if (element.getAttribute('display') === 'none') return true
  return /(?:^|;)\s*display\s*:\s*none/i.test(element.getAttribute('style') ?? '')
}

/** The assets keep alarm/liquid layers as `display: none`; they are never visible, so they are dropped. */
function removeHiddenElements(root: Element) {
  for (const child of [...root.children]) {
    if (isHidden(child)) child.remove()
    else removeHiddenElements(child)
  }
}

const URL_REFERENCE = /url\(\s*['"]?#([^)'"\s]+)['"]?\s*\)/g

function collectReferences(root: Element): Set<string> {
  const ids = new Set<string>()
  const visit = (element: Element) => {
    for (const attribute of element.attributes) {
      const name = attribute.name.toLowerCase()
      if (name === 'href' || name === 'xlink:href') {
        if (attribute.value.startsWith('#')) ids.add(attribute.value.slice(1))
      } else if (attribute.value.includes('url(')) {
        for (const match of attribute.value.matchAll(URL_REFERENCE)) ids.add(match[1])
      }
    }
    for (const child of element.children) visit(child)
  }
  visit(root)
  return ids
}

/** Drops gradients, patterns, masks … that no remaining element uses (the hidden liquid layers need most of them). */
function removeUnreferencedDefinitions(root: Element) {
  for (let pass = 0; pass < 8; pass += 1) {
    const referenced = collectReferences(root)
    let removed = false
    const visit = (element: Element) => {
      for (const child of [...element.children]) {
        const id = child.getAttribute('id')
        if (REFERENCED_ONLY.has(child.localName.toLowerCase()) && (!id || !referenced.has(id))) {
          child.remove()
          removed = true
        } else visit(child)
      }
    }
    visit(root)
    if (!removed) break
  }
  for (const defs of [...root.getElementsByTagName('defs')]) if (defs.children.length === 0) defs.remove()
}

/** Prefixes every id (and its `url(#…)` / `href` references) so the copy is independent of any other SVG in the page. */
export function prefixSvgIds(root: Element, prefix: string) {
  const ids = new Set<string>()
  const collect = (element: Element) => {
    const id = element.getAttribute('id')
    if (id) ids.add(id)
    for (const child of element.children) collect(child)
  }
  collect(root)
  if (ids.size === 0) return
  const rename = (element: Element) => {
    const id = element.getAttribute('id')
    if (id) element.setAttribute('id', `${prefix}${id}`)
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase()
      if (name === 'href' || name === 'xlink:href') {
        if (attribute.value.startsWith('#') && ids.has(attribute.value.slice(1)))
          element.setAttribute(attribute.name, `#${prefix}${attribute.value.slice(1)}`)
      } else if (attribute.value.includes('url(')) {
        element.setAttribute(
          attribute.name,
          attribute.value.replace(URL_REFERENCE, (whole, id: string) => (ids.has(id) ? `url(#${prefix}${id})` : whole)),
        )
      }
    }
    for (const child of element.children) rename(child)
  }
  rename(root)
}

// ---------------------------------------------------------------- colors

const NAMED_COLORS: Readonly<Record<string, string>> = { white: '#ffffff', black: '#000000' }

/** `#rrggbb` of a hex or named (white/black) color; opacity channels are ignored. */
export function normalizeHex(value: string | null | undefined): string | null {
  if (!value) return null
  const text = value.trim().toLowerCase()
  if (NAMED_COLORS[text]) return NAMED_COLORS[text]
  const match = /^#([0-9a-f]{3,8})$/.exec(text)
  if (!match) return null
  const digits = match[1]
  if (digits.length === 3 || digits.length === 4)
    return `#${digits[0]}${digits[0]}${digits[1]}${digits[1]}${digits[2]}${digits[2]}`
  if (digits.length === 6 || digits.length === 8) return `#${digits.slice(0, 6)}`
  return null
}

function channels(hex: string): [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ]
}

/** Liquid/level fill of tanks and meters: the visible "status" layer of the static assets. */
const LIQUID_COLOR = '#1ec1f4'

type PaintClass = 'white' | 'chromatic' | 'light' | 'mid' | 'dark'

function classifyPaint(hex: string): PaintClass {
  if (hex === '#ffffff') return 'white'
  const [r, g, b] = channels(hex)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const lightness = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  if (max > 0 && (max - min) / max > 0.2 && lightness > 0.08) return 'chromatic'
  if (lightness >= 0.75) return 'light'
  if (lightness >= 0.2) return 'mid'
  return 'dark'
}

const SAFE_ZONE_COLOR =
  /^(?:#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|(?:rgb|hsl)a?\(\s*[-\d.%\s,/]+\)|[a-z]{3,20})$/i
const NON_COLOR_KEYWORDS = new Set(['none', 'inherit', 'initial', 'unset', 'currentcolor', 'revert'])

/**
 * A color a zone can be painted with: a plain CSS color. CSS variables, keywords like
 * `none`/`currentColor` and anything else is rejected, because an image cannot resolve them.
 */
export function scadaZoneColorValue(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  if (!text || NON_COLOR_KEYWORDS.has(text.toLowerCase()) || !SAFE_ZONE_COLOR.test(text)) return undefined
  return text
}

// ---------------------------------------------------------------- analysis

function* paintedElements(root: Element, insideNonRendered = false): Generator<Element> {
  for (const child of root.children) {
    const nonRendered = insideNonRendered || NON_RENDERED.has(child.localName.toLowerCase())
    if (!nonRendered) yield child
    yield* paintedElements(child, nonRendered)
  }
}

function numericAttribute(element: Element, name: string): number {
  const value = Number.parseFloat(element.getAttribute(name) ?? '')
  return Number.isFinite(value) ? value : 1
}

interface Candidate {
  zone: ScadaColorZone
  attribute: PaintAttribute
  color: string
}

/** Fills thinner than this are shading and highlights; they stay as drawn so the depth is kept. */
const MIN_FILL_OPACITY = 0.85
/** Strokes fainter than this are soft borders, not outlines. */
const MIN_STROKE_OPACITY = 0.3

interface RawPaint {
  attribute: PaintAttribute
  color: string
  kind: PaintClass
}

function rawPaint(element: Element, attribute: PaintAttribute): RawPaint | null {
  const color = normalizeHex(element.getAttribute(attribute))
  if (!color) return null
  const opacity = numericAttribute(element, attribute === 'fill' ? 'fill-opacity' : 'stroke-opacity')
  if (opacity < (attribute === 'fill' ? MIN_FILL_OPACITY : MIN_STROKE_OPACITY)) return null
  return { attribute, color, kind: classifyPaint(color) }
}

/**
 * The solid colors that make up the main body: colored fills, else white, else the most
 * used light gray (3D tanks and housings are gray with shading gradients on top).
 */
function bodyColors(fills: readonly RawPaint[]): Set<string> {
  const chromatic = fills.filter((paint) => paint.kind === 'chromatic' && paint.color !== LIQUID_COLOR)
  if (chromatic.length > 0) return new Set(chromatic.map((paint) => paint.color))
  if (fills.some((paint) => paint.kind === 'white')) return new Set(['#ffffff'])
  const lights = new Map<string, number>()
  for (const paint of fills) if (paint.kind === 'light') lights.set(paint.color, (lights.get(paint.color) ?? 0) + 1)
  const top = [...lights.entries()].sort((a, b) => b[1] - a[1])[0]
  return new Set(top ? [top[0]] : [])
}

function classifyPaintZone(paint: RawPaint, body: ReadonlySet<string>): Candidate | null {
  const { attribute, color, kind } = paint
  if (attribute === 'stroke') return kind === 'dark' || kind === 'mid' ? { zone: 'outline', attribute, color } : null
  if (color === LIQUID_COLOR) return { zone: 'status', attribute, color }
  if (body.has(color)) return { zone: 'primary', attribute, color }
  if (kind === 'light' || kind === 'mid') return { zone: 'secondary', attribute, color }
  if (kind === 'dark') return { zone: 'outline', attribute, color }
  return null
}

/** Zones of a symbol and the original paints each one replaces. */
export function analyzeScadaSvg(root: Element): ScadaZoneInfo[] {
  const raw: RawPaint[] = []
  for (const element of paintedElements(root)) {
    for (const attribute of ['fill', 'stroke'] as const) {
      const paint = rawPaint(element, attribute)
      if (paint) raw.push(paint)
    }
  }
  const body = bodyColors(raw.filter((paint) => paint.attribute === 'fill'))
  const counts = new Map<string, { candidate: Candidate; count: number }>()
  for (const paint of raw) {
    const candidate = classifyPaintZone(paint, body)
    if (!candidate) continue
    const key = `${candidate.zone}|${candidate.attribute}|${candidate.color}`
    const entry = counts.get(key)
    if (entry) entry.count += 1
    else counts.set(key, { candidate, count: 1 })
  }
  const present = new Set([...counts.values()].map((entry) => entry.candidate.zone))
  // A drawing that is only lines (connectors): the lines are its main color.
  const promoteOutline = present.size === 1 && present.has('outline')
  const zones: ScadaZoneInfo[] = []
  for (const zone of SCADA_COLOR_ZONES) {
    const entries = [...counts.values()].filter((entry) => entry.candidate.zone === zone)
    if (entries.length === 0) continue
    const byColor = new Map<string, number>()
    for (const entry of entries)
      byColor.set(entry.candidate.color, (byColor.get(entry.candidate.color) ?? 0) + entry.count)
    const original = [...byColor.entries()].sort((a, b) => b[1] - a[1])[0][0]
    zones.push({
      zone: promoteOutline ? 'primary' : zone,
      original,
      paints: entries.map((entry) => ({ attribute: entry.candidate.attribute, color: entry.candidate.color })),
    })
  }
  return zones
}

/** Rewrites the paints of the zones that have a color. Other paints, gradients and opacities stay as drawn. */
export function applyScadaZoneColors(root: Element, zones: readonly ScadaZoneInfo[], colors: ScadaZoneColors) {
  const target = new Map<string, string>()
  for (const info of zones) {
    const color = scadaZoneColorValue(colors[info.zone])
    if (!color) continue
    for (const paint of info.paints) target.set(`${paint.attribute}|${paint.color}`, color)
  }
  if (target.size === 0) return
  for (const element of paintedElements(root)) {
    for (const attribute of ['fill', 'stroke'] as const) {
      const hex = normalizeHex(element.getAttribute(attribute))
      const color = hex ? target.get(`${attribute}|${hex}`) : undefined
      if (color) element.setAttribute(attribute, color)
    }
  }
}

// ---------------------------------------------------------------- slices

export interface ScadaCrop {
  x: number
  y: number
  width: number
  height: number
}

export interface ScadaSliceOptions {
  crop: ScadaCrop
  /** Pixel size of the drawn slice. */
  width: number
  height: number
  /** Stretch the crop to the size (body slices), or keep its proportions. */
  stretch?: boolean
  /** Outline width in px for every stroke (kept constant while the slice is scaled), or untouched when unset. */
  outlineWidth?: number
  idPrefix: string
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000
}

/** Serialized copy of the symbol showing only `crop`, drawn at an exact pixel size. */
export function sliceScadaSvg(source: SVGSVGElement, options: ScadaSliceOptions): string {
  const copy = source.cloneNode(true) as SVGSVGElement
  const { crop } = options
  copy.setAttribute('viewBox', `${round(crop.x)} ${round(crop.y)} ${round(crop.width)} ${round(crop.height)}`)
  copy.setAttribute('width', String(round(options.width)))
  copy.setAttribute('height', String(round(options.height)))
  copy.setAttribute('preserveAspectRatio', options.stretch ? 'none' : 'xMidYMid meet')
  copy.setAttribute('overflow', 'hidden')
  if (options.outlineWidth !== undefined) {
    for (const element of paintedElements(copy)) {
      const stroke = element.getAttribute('stroke')
      if (!stroke || stroke === 'none') continue
      element.setAttribute('vector-effect', 'non-scaling-stroke')
      element.setAttribute('stroke-width', String(options.outlineWidth))
    }
  }
  prefixSvgIds(copy, options.idPrefix)
  return new XMLSerializer().serializeToString(copy)
}

export function scadaSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
