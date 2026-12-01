import { createElement, useId, type CSSProperties, type ReactElement, type ReactNode } from 'react'

export interface GradientStop {
  color: string
  /** Position along the gradient, 0..100 (%). */
  position: number
}

export interface LinearGradientPaint {
  type: 'linear'
  /** CSS angle in degrees (0 = bottom→top, 90 = left→right, 180 = top→bottom). */
  angle: number
  stops: GradientStop[]
}

export interface RadialGradientPaint {
  type: 'radial'
  shape: 'circle' | 'ellipse'
  /** Centre in % of the box, 0..100. */
  centerX: number
  centerY: number
  stops: GradientStop[]
}

export type GradientPaint = LinearGradientPaint | RadialGradientPaint
export type PaintTarget = 'background' | 'text' | 'border'

export interface PaintBorderOptions {
  /** Border radius of the element; when non-zero, uses the 2-layer padding-box/border-box technique. */
  radius?: string | number
  /** Inner background painted in the padding-box when drawing a rounded gradient border. */
  innerBackground?: string
}

export interface SvgPaintOptions {
  gradientUnits?: 'objectBoundingBox' | 'userSpaceOnUse'
  /** Width in user units when `gradientUnits` is `'userSpaceOnUse'`. */
  width?: number
  /** Height in user units when `gradientUnits` is `'userSpaceOnUse'`. */
  height?: number
}

export interface SvgPaintResult {
  /** Plain colour string or `url(#<id>)` referencing the generated SVG gradient. */
  paint: string
  /** `<linearGradient>` or `<radialGradient>` element to render inside `<defs>`, or `null` for solid colours. */
  defs: ReactNode | null
}

const SVG_NS = 'http://www.w3.org/2000/svg'

const DIRECTION_ANGLES: Readonly<Record<string, number>> = {
  'to top': 0,
  'to top right': 45,
  'to right top': 45,
  'to right': 90,
  'to bottom right': 135,
  'to right bottom': 135,
  'to bottom': 180,
  'to bottom left': 225,
  'to left bottom': 225,
  'to left': 270,
  'to top left': 315,
  'to left top': 315,
}

const POSITION_KEYWORDS: Readonly<Record<string, number>> = {
  left: 0,
  top: 0,
  center: 50,
  right: 100,
  bottom: 100,
}

function roundNum(value: number, decimals = 2): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Splits a CSS function argument list on top-level commas, respecting nested parentheses. */
function splitTopLevelCommas(input: string): string[] | null {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]
    if (ch === '(') depth += 1
    else if (ch === ')') {
      depth -= 1
      if (depth < 0) return null
    } else if (ch === ',' && depth === 0) {
      parts.push(input.slice(start, i).trim())
      start = i + 1
    }
  }
  if (depth !== 0) return null
  parts.push(input.slice(start).trim())
  return parts
}

function extractFunctionArgs(value: string, fnName: 'linear-gradient' | 'radial-gradient'): string | null {
  const trimmed = value.trim()
  const lower = trimmed.toLowerCase()
  const prefix = `${fnName}(`
  if (!lower.startsWith(prefix) || !trimmed.endsWith(')')) return null
  const inner = trimmed.slice(prefix.length, -1)
  // Verify the opening '(' matches the final ')' and does not close early (e.g. multi-layer backgrounds).
  let depth = 1
  for (let i = 0; i < inner.length; i += 1) {
    if (inner[i] === '(') depth += 1
    else if (inner[i] === ')') {
      depth -= 1
      if (depth === 0) return null
    }
  }
  return depth === 1 ? inner.trim() : null
}

function parseAngleToken(token: string): number | null {
  const normalized = token.trim().toLowerCase().replace(/\s+/g, ' ')
  if (normalized in DIRECTION_ANGLES) return DIRECTION_ANGLES[normalized]
  const deg = /^(-?\d+(?:\.\d+)?)\s*deg$/.exec(normalized)
  if (deg) return Number(deg[1])
  const turn = /^(-?\d+(?:\.\d+)?)\s*turn$/.exec(normalized)
  if (turn) return roundNum(Number(turn[1]) * 360)
  const rad = /^(-?\d+(?:\.\d+)?)\s*rad$/.exec(normalized)
  if (rad) return roundNum((Number(rad[1]) * 180) / Math.PI)
  const grad = /^(-?\d+(?:\.\d+)?)\s*grad$/.exec(normalized)
  if (grad) return roundNum(Number(grad[1]) * 0.9)
  return null
}

function parsePercentOrKeyword(token: string): number | null {
  const lower = token.toLowerCase()
  if (lower in POSITION_KEYWORDS) return POSITION_KEYWORDS[lower]
  const pct = /^(-?\d+(?:\.\d+)?)%$/.exec(lower)
  return pct ? clamp(Number(pct[1]), 0, 100) : null
}

function parseRadialHeader(token: string): { shape: 'circle' | 'ellipse'; centerX: number; centerY: number } | null {
  const trimmed = token.trim().toLowerCase()
  const atIndex = trimmed.search(/\bat\b/)
  const beforeAt = (atIndex >= 0 ? trimmed.slice(0, atIndex) : trimmed).trim()
  const afterAt = atIndex >= 0 ? trimmed.slice(atIndex + 2).trim() : ''

  let shape: 'circle' | 'ellipse' = 'ellipse'
  let hasHeaderToken = false
  if (beforeAt) {
    const words = beforeAt.split(/\s+/)
    const validKeywords = new Set([
      'circle',
      'ellipse',
      'closest-side',
      'farthest-side',
      'closest-corner',
      'farthest-corner',
    ])
    if (!words.every((w) => validKeywords.has(w))) return null
    if (words.includes('circle')) shape = 'circle'
    else if (words.includes('ellipse')) shape = 'ellipse'
    hasHeaderToken = true
  }

  let centerX = 50
  let centerY = 50
  if (atIndex >= 0) {
    const coords = afterAt.split(/\s+/).filter(Boolean)
    if (coords.length === 0 || coords.length > 2) return null
    const x = parsePercentOrKeyword(coords[0])
    const y = coords.length === 2 ? parsePercentOrKeyword(coords[1]) : 50
    if (x === null || y === null) return null
    centerX = x
    centerY = y
    hasHeaderToken = true
  }

  return hasHeaderToken ? { shape, centerX, centerY } : null
}

function parseRawStop(token: string): { color: string; position?: number } | null {
  const trimmed = token.trim()
  if (!trimmed) return null
  // Trailing percentage position after the colour token (respecting nested parens).
  const match = /^(.*\S)\s+(-?\d+(?:\.\d+)?)%$/.exec(trimmed)
  if (match) {
    const color = match[1].trim()
    if (!color) return null
    return { color, position: clamp(Number(match[2]), 0, 100) }
  }
  return { color: trimmed }
}

function parseStops(tokens: readonly string[]): GradientStop[] | null {
  if (tokens.length < 2) return null
  const parsed: Array<{ color: string; position?: number }> = []
  for (const token of tokens) {
    const stop = parseRawStop(token)
    if (!stop) return null
    parsed.push(stop)
  }
  const last = parsed.length - 1
  if (parsed[0].position === undefined) parsed[0].position = 0
  if (parsed[last].position === undefined) parsed[last].position = 100

  // Fill any omitted interior stop positions linearly between their neighbours.
  let i = 0
  while (i < parsed.length) {
    if (parsed[i].position !== undefined) {
      i += 1
      continue
    }
    const prevIdx = i - 1
    let nextIdx = i + 1
    while (nextIdx < parsed.length && parsed[nextIdx].position === undefined) nextIdx += 1
    const startPos = parsed[prevIdx].position!
    const endPos = parsed[nextIdx].position!
    const span = nextIdx - prevIdx
    for (let j = prevIdx + 1; j < nextIdx; j += 1) {
      parsed[j].position = roundNum(startPos + ((endPos - startPos) * (j - prevIdx)) / span)
    }
    i = nextIdx
  }

  return parsed.map((stop) => ({ color: stop.color, position: roundNum(clamp(stop.position!, 0, 100)) }))
}

/** Parses a standard CSS `linear-gradient(...)` or `radial-gradient(...)` string into structured data. */
export function parseGradientPaint(value: unknown): GradientPaint | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null

  const linearInner = extractFunctionArgs(trimmed, 'linear-gradient')
  if (linearInner !== null) {
    const parts = splitTopLevelCommas(linearInner)
    if (!parts || parts.length < 2) return null
    const parsedAngle = parseAngleToken(parts[0])
    const angle = parsedAngle ?? 180
    const stopTokens = parsedAngle !== null ? parts.slice(1) : parts
    const stops = parseStops(stopTokens)
    if (!stops) return null
    return { type: 'linear', angle: roundNum(angle), stops }
  }

  const radialInner = extractFunctionArgs(trimmed, 'radial-gradient')
  if (radialInner !== null) {
    const parts = splitTopLevelCommas(radialInner)
    if (!parts || parts.length < 2) return null
    const header = parseRadialHeader(parts[0])
    const stopTokens = header ? parts.slice(1) : parts
    const stops = parseStops(stopTokens)
    if (!stops) return null
    return {
      type: 'radial',
      shape: header?.shape ?? 'ellipse',
      centerX: roundNum(header?.centerX ?? 50),
      centerY: roundNum(header?.centerY ?? 50),
      stops,
    }
  }

  return null
}

/** True when `value` is a valid CSS linear or radial gradient string. */
export function isGradientPaint(value: unknown): boolean {
  return parseGradientPaint(value) !== null
}

/** Formats a structured gradient into the canonical CSS string stored in widget/screen configs. */
export function formatGradientPaint(gradient: GradientPaint): string {
  const stops =
    gradient.stops.length >= 2
      ? gradient.stops
      : [
          { color: gradient.stops[0]?.color ?? '#ffffff', position: 0 },
          { color: gradient.stops[0]?.color ?? '#94a3b8', position: 100 },
        ]
  const stopsCss = stops
    .map((stop) => `${stop.color.trim() || '#000000'} ${roundNum(clamp(stop.position, 0, 100))}%`)
    .join(', ')
  if (gradient.type === 'linear') {
    const angle = Number.isFinite(gradient.angle) ? roundNum(gradient.angle) : 180
    return `linear-gradient(${angle}deg, ${stopsCss})`
  }
  const shape = gradient.shape === 'circle' ? 'circle' : 'ellipse'
  const cx = Number.isFinite(gradient.centerX) ? roundNum(clamp(gradient.centerX, 0, 100)) : 50
  const cy = Number.isFinite(gradient.centerY) ? roundNum(clamp(gradient.centerY, 0, 100)) : 50
  return `radial-gradient(${shape} at ${cx}% ${cy}%, ${stopsCss})`
}

/** Creates a default 2-stop gradient seeded from an existing solid colour when switching modes. */
export function defaultGradientPaint(type: 'linear' | 'radial', baseColor?: string): GradientPaint {
  const first = paintFallbackColor(baseColor, '#2563eb')
  const second = first.toLowerCase() === '#0ea5e9' ? '#1e3a8a' : '#0ea5e9'
  const stops: GradientStop[] = [
    { color: first, position: 0 },
    { color: second, position: 100 },
  ]
  if (type === 'radial') {
    return { type: 'radial', shape: 'circle', centerX: 50, centerY: 50, stops }
  }
  return { type: 'linear', angle: 180, stops }
}

/** Compact display label for gradient values inside text inputs (e.g. `"Linear 180°"`, `"Radial"`). */
export function gradientSummaryLabel(
  value: string,
  labels?: { linear?: string; radial?: string },
): string {
  const parsed = parseGradientPaint(value)
  if (!parsed) return value
  if (parsed.type === 'linear') {
    return `${labels?.linear ?? 'Linear'} ${Math.round(parsed.angle)}°`
  }
  return labels?.radial ?? 'Radial'
}

/** Representative solid colour (first stop for gradients, or the colour itself) for places that cannot draw gradients. */
export function paintFallbackColor(value: string | undefined | null, fallback = '#000000'): string {
  if (!value || !value.trim()) return fallback
  const parsed = parseGradientPaint(value)
  if (parsed) {
    const first = parsed.stops[0]?.color?.trim()
    return first || fallback
  }
  return value.trim()
}

/** Applies a solid-colour transform to a plain colour or to every stop of a gradient. */
export function mapPaintColors(value: string, transform: (solidColor: string) => string): string {
  const parsed = parseGradientPaint(value)
  if (!parsed) return transform(value)
  return formatGradientPaint({
    ...parsed,
    stops: parsed.stops.map((stop) => ({ ...stop, color: transform(stop.color) })),
  })
}

function hasNonZeroRadius(radius: string | number | undefined): boolean {
  if (typeof radius === 'number') return Number.isFinite(radius) && radius > 0
  if (typeof radius === 'string') {
    const matches = radius.match(/-?\d+(?:\.\d+)?/g)
    return Boolean(matches?.some((num) => Number(num) > 0))
  }
  return false
}

/**
 * Converts a solid or gradient paint string into React inline CSS properties for `background`, `text`, or `border`.
 * Solid colours use standard properties so legacy styles stay unchanged.
 */
export function paintToCss(
  value: string | undefined | null,
  target: PaintTarget,
  options?: PaintBorderOptions,
): CSSProperties {
  if (!value || !value.trim()) return {}
  const paint = value.trim()
  const gradient = isGradientPaint(paint)

  if (target === 'background') {
    return gradient ? { background: paint } : { backgroundColor: paint }
  }

  if (target === 'text') {
    if (!gradient) return { color: paint }
    return {
      backgroundImage: paint,
      WebkitBackgroundClip: 'text',
      backgroundClip: 'text',
      color: 'transparent',
      WebkitTextFillColor: 'transparent',
    }
  }

  // target === 'border'
  if (!gradient) return { borderColor: paint }

  if (hasNonZeroRadius(options?.radius) && options?.innerBackground !== 'transparent') {
    const inner = options?.innerBackground?.trim() || 'var(--hmi-surface, #ffffff)'
    const innerLayer = isGradientPaint(inner)
      ? `${inner} padding-box`
      : `linear-gradient(${inner}, ${inner}) padding-box`
    return {
      borderColor: 'transparent',
      background: `${innerLayer}, ${paint} border-box`,
    }
  }

  return {
    borderColor: 'transparent',
    borderImage: `${paint} 1`,
  }
}

/** Converts a CSS linear-gradient angle (0deg = bottom→top, clockwise) into SVG `x1/y1/x2/y2` percentages. */
export function cssAngleToSvgCoords(angleDeg: number): { x1: string; y1: string; x2: string; y2: string } {
  const rad = (((Number.isFinite(angleDeg) ? angleDeg : 180) % 360) * Math.PI) / 180
  const sin = Math.sin(rad)
  const cos = Math.cos(rad)
  // CSS Images Level 3 gradient line length on a unit square: |sin(a)| + |cos(a)|.
  const halfLen = (Math.abs(sin) + Math.abs(cos)) / 2
  const dx = halfLen * sin
  const dy = halfLen * cos
  return {
    x1: `${roundNum((0.5 - dx) * 100)}%`,
    y1: `${roundNum((0.5 + dy) * 100)}%`,
    x2: `${roundNum((0.5 + dx) * 100)}%`,
    y2: `${roundNum((0.5 - dy) * 100)}%`,
  }
}

/** Splits an 8/4-digit hex or rgba colour into SVG-safe `stopColor` + `stopOpacity`. */
export function splitSvgStopColor(color: string): { stopColor: string; stopOpacity?: number } {
  const trimmed = color.trim()
  if (trimmed.toLowerCase() === 'transparent') {
    return { stopColor: '#000000', stopOpacity: 0 }
  }
  const hex8 = /^#([0-9a-f]{6})([0-9a-f]{2})$/i.exec(trimmed)
  if (hex8) {
    const opacity = roundNum(parseInt(hex8[2], 16) / 255, 3)
    return opacity >= 1 ? { stopColor: `#${hex8[1]}` } : { stopColor: `#${hex8[1]}`, stopOpacity: opacity }
  }
  const hex4 = /^#([0-9a-f])([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(trimmed)
  if (hex4) {
    const rgb = `#${hex4[1]}${hex4[1]}${hex4[2]}${hex4[2]}${hex4[3]}${hex4[3]}`
    const opacity = roundNum(parseInt(`${hex4[4]}${hex4[4]}`, 16) / 255, 3)
    return opacity >= 1 ? { stopColor: rgb } : { stopColor: rgb, stopOpacity: opacity }
  }
  const rgba = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})[\s,/]+([\d.]+%?)\s*\)$/i.exec(trimmed)
  if (rgba) {
    const raw = rgba[4]
    const opacity = roundNum(clamp(raw.endsWith('%') ? parseFloat(raw) / 100 : parseFloat(raw), 0, 1), 3)
    const rgb = `rgb(${rgba[1]}, ${rgba[2]}, ${rgba[3]})`
    return opacity >= 1 ? { stopColor: rgb } : { stopColor: rgb, stopOpacity: opacity }
  }
  return { stopColor: trimmed }
}

function sortedStops(stops: readonly GradientStop[]): GradientStop[] {
  return [...stops].sort((a, b) => a.position - b.position)
}

function userSpaceCoords(angleDeg: number, width: number, height: number) {
  const coords = cssAngleToSvgCoords(angleDeg)
  const px = (pct: string, dim: number) => roundNum((parseFloat(pct) / 100) * dim)
  return {
    x1: px(coords.x1, width),
    y1: px(coords.y1, height),
    x2: px(coords.x2, width),
    y2: px(coords.y2, height),
  }
}

/** Builds a React `<linearGradient>` or `<radialGradient>` element for an SVG `<defs>` block. */
export function buildSvgGradientElement(
  gradient: GradientPaint,
  id: string,
  options?: SvgPaintOptions,
): ReactElement {
  const units = options?.gradientUnits ?? 'objectBoundingBox'
  const stops = sortedStops(gradient.stops).map((stop, index) => {
    const { stopColor, stopOpacity } = splitSvgStopColor(stop.color)
    return createElement('stop', {
      key: index,
      offset: `${roundNum(clamp(stop.position, 0, 100))}%`,
      stopColor,
      stopOpacity,
    })
  })

  if (gradient.type === 'linear') {
    const coords =
      units === 'userSpaceOnUse' && options?.width && options?.height
        ? userSpaceCoords(gradient.angle, options.width, options.height)
        : cssAngleToSvgCoords(gradient.angle)
    return createElement('linearGradient', { key: id, id, gradientUnits: units, ...coords }, stops)
  }

  if (units === 'userSpaceOnUse' && options?.width && options?.height) {
    const cx = roundNum((gradient.centerX / 100) * options.width)
    const cy = roundNum((gradient.centerY / 100) * options.height)
    const r = roundNum(Math.hypot(options.width, options.height) / 2)
    return createElement('radialGradient', { key: id, id, gradientUnits: units, cx, cy, r }, stops)
  }

  return createElement(
    'radialGradient',
    {
      key: id,
      id,
      gradientUnits: units,
      cx: `${roundNum(gradient.centerX)}%`,
      cy: `${roundNum(gradient.centerY)}%`,
      r: '50%',
    },
    stops,
  )
}

/** Non-hook version of `useSvgPaint` for dynamic lists (e.g. chart series). */
export function resolveSvgPaint(
  value: string | undefined | null,
  id: string,
  options?: SvgPaintOptions,
): SvgPaintResult {
  if (!value) return { paint: '', defs: null }
  const parsed = parseGradientPaint(value)
  if (!parsed) return { paint: value, defs: null }
  return {
    paint: `url(#${id})`,
    defs: buildSvgGradientElement(parsed, id, options),
  }
}

/**
 * React hook returning `{ paint, defs }` for SVG `fill`/`stroke` attributes.
 * Plain colours pass through with `defs: null`; CSS gradients generate `<linearGradient>`/`<radialGradient>`
 * and return `paint: 'url(#...)'`.
 */
export function useSvgPaint(
  value: string | undefined | null,
  idPrefix?: string,
  options?: SvgPaintOptions,
): SvgPaintResult {
  const reactId = useId()
  const safePrefix = (idPrefix || 'paint').replace(/[^a-zA-Z0-9_-]/g, '')
  const safeUid = reactId.replace(/[^a-zA-Z0-9_-]/g, '')
  const id = `${safePrefix}-${safeUid}`
  return resolveSvgPaint(value, id, options)
}

/** Appends a DOM `<linearGradient>` or `<radialGradient>` element into an SVG `<defs>` (for serialized SVG strings). */
export function appendSvgDomGradient(doc: Document, defs: Element, gradient: GradientPaint, id: string): void {
  const el =
    gradient.type === 'linear'
      ? doc.createElementNS(SVG_NS, 'linearGradient')
      : doc.createElementNS(SVG_NS, 'radialGradient')
  el.setAttribute('id', id)
  el.setAttribute('gradientUnits', 'objectBoundingBox')
  if (gradient.type === 'linear') {
    const coords = cssAngleToSvgCoords(gradient.angle)
    el.setAttribute('x1', coords.x1)
    el.setAttribute('y1', coords.y1)
    el.setAttribute('x2', coords.x2)
    el.setAttribute('y2', coords.y2)
  } else {
    el.setAttribute('cx', `${roundNum(gradient.centerX)}%`)
    el.setAttribute('cy', `${roundNum(gradient.centerY)}%`)
    el.setAttribute('r', '50%')
  }
  for (const stop of sortedStops(gradient.stops)) {
    const stopEl = doc.createElementNS(SVG_NS, 'stop')
    const { stopColor, stopOpacity } = splitSvgStopColor(stop.color)
    stopEl.setAttribute('offset', `${roundNum(clamp(stop.position, 0, 100))}%`)
    stopEl.setAttribute('stop-color', stopColor)
    if (stopOpacity !== undefined) stopEl.setAttribute('stop-opacity', String(stopOpacity))
    el.appendChild(stopEl)
  }
  defs.appendChild(el)
}
