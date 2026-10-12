/**
 * Smart-resize ("stretch") layout of the straight pipe and connector symbols.
 *
 * Each symbol is cut along its long axis (viewBox units of the bundled SVG):
 *
 * - `end`      connector/flange or arrow; fixed size, scaled by the connector size;
 * - `body`     fixed piece of the pipe (border corner, torn break); scaled by the thickness;
 * - `stretch`  uniform piece of the pipe body; the only part that grows with the length.
 *
 * A stretch piece is a 1-unit sample of the original drawing stretched along the axis, so
 * the gradient across the pipe and the soft border stay exactly as drawn. `cross` is the
 * extent of the piece across the pipe; every piece of one symbol is centered on the same line.
 *
 * Numbers come from the SVG files in src/assets/scada-symbols; scada-stretch.utils.test.ts
 * checks them against the files.
 */
export type ScadaStretchKind = 'end' | 'body' | 'stretch'

export interface ScadaStretchSegment {
  kind: ScadaStretchKind
  from: number
  to: number
  /** Extent across the pipe, in viewBox units. */
  cross: readonly [number, number]
}

export interface ScadaStretchSpec {
  /** Direction of the long axis. */
  orientation: 'horizontal' | 'vertical'
  /** Length of the long axis of the viewBox. */
  axisLength: number
  /** Thickness of the pipe body in viewBox units (what the thickness setting replaces). */
  bodyThickness: number
  /** Cross extent of the connector in viewBox units (what the connector size replaces). */
  endSize: number
  /** Stroke widths stay at the outline width setting while the piece is scaled. */
  constantOutline: boolean
  segments: readonly ScadaStretchSegment[]
}

const PIPE_BODY: readonly [number, number] = [64, 136]
const PIPE_END: readonly [number, number] = [50, 150]
const LINE_BODY: readonly [number, number] = [97, 103]
const ARROW: readonly [number, number] = [71, 129]

/** Straight pipe: connector, border corner, stretch, border corner, connector. */
function pipe(orientation: ScadaStretchSpec['orientation'], axisLength: number): ScadaStretchSpec {
  return {
    orientation,
    axisLength,
    bodyThickness: 72,
    endSize: 100,
    constantOutline: true,
    segments: [
      { kind: 'end', from: 0, to: 14, cross: PIPE_END },
      { kind: 'body', from: 14, to: 17, cross: PIPE_BODY },
      { kind: 'stretch', from: 17, to: axisLength - 17, cross: PIPE_BODY },
      { kind: 'body', from: axisLength - 17, to: axisLength - 14, cross: PIPE_BODY },
      { kind: 'end', from: axisLength - 14, to: axisLength, cross: PIPE_END },
    ],
  }
}

/** Pipe with a torn break: two stretch pieces around the fixed break. */
function brokenPipe(
  orientation: ScadaStretchSpec['orientation'],
  axisLength: number,
  breakFrom: number,
  breakTo: number,
): ScadaStretchSpec {
  return {
    orientation,
    axisLength,
    bodyThickness: 72,
    endSize: 100,
    constantOutline: true,
    segments: [
      { kind: 'end', from: 0, to: 14, cross: PIPE_END },
      { kind: 'body', from: 14, to: 17, cross: PIPE_BODY },
      { kind: 'stretch', from: 17, to: breakFrom, cross: PIPE_BODY },
      { kind: 'body', from: breakFrom, to: breakTo, cross: PIPE_END },
      { kind: 'stretch', from: breakTo, to: axisLength - 17, cross: PIPE_BODY },
      { kind: 'body', from: axisLength - 17, to: axisLength - 14, cross: PIPE_BODY },
      { kind: 'end', from: axisLength - 14, to: axisLength, cross: PIPE_END },
    ],
  }
}

/** Line with a direction arrow in the middle: the arrow keeps its size. */
function connector(orientation: ScadaStretchSpec['orientation'], axisLength: number): ScadaStretchSpec {
  const middle = axisLength / 2
  return {
    orientation,
    axisLength,
    bodyThickness: 6,
    endSize: 58,
    constantOutline: false,
    segments: [
      { kind: 'stretch', from: 0, to: middle - 29, cross: LINE_BODY },
      { kind: 'end', from: middle - 29, to: middle + 29, cross: ARROW },
      { kind: 'stretch', from: middle + 29, to: axisLength, cross: LINE_BODY },
    ],
  }
}

export const SCADA_STRETCH_SPECS: Readonly<Record<string, ScadaStretchSpec>> = {
  'horizontal-pipe': pipe('horizontal', 200),
  'long-horizontal-pipe': pipe('horizontal', 400),
  'extra-long-horizontal-pipe': pipe('horizontal', 800),
  'vertical-pipe': pipe('vertical', 200),
  'long-vertical-pipe': pipe('vertical', 400),
  'extra-long-vertical-pipe': pipe('vertical', 800),
  'horizontal-broken-pipe': brokenPipe('horizontal', 200, 73, 125),
  'long-horizontal-broken-pipe': brokenPipe('horizontal', 400, 178, 238),
  'vertical-broken-pipe': brokenPipe('vertical', 200, 75, 127),
  'long-vertical-broken-pipe': brokenPipe('vertical', 400, 162, 223),
  'horizontal-connector-hp': connector('horizontal', 200),
  'long-horizontal-connector-hp': connector('horizontal', 400),
  'vertical-connector-hp': connector('vertical', 200),
  'long-vertical-connector-hp': connector('vertical', 400),
}
