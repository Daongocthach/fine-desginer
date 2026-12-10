/** Null default means unset: the renderer, theme or bound data supplies a fallback. */
export interface ConfigKey {
  type:
    | 'number'
    | 'string'
    | 'boolean'
    | 'color'
    | 'css-background'
    | 'enum'
    | 'array'
    | 'object';
  default: unknown;
  meaning: string;
  values?: readonly string[];
}
export interface WidgetConfigCatalog {
  keys: Record<string, ConfigKey>;
  unsupported: string[];
}
export function key(
  type: ConfigKey['type'],
  defaultValue: unknown,
  meaning: string,
  values?: readonly string[],
): ConfigKey {
  return {
    type,
    default: defaultValue,
    meaning,
    ...(values ? { values } : {}),
  };
}

/** WidgetRenderer frame settings, shared by every widget type. */
export const FRAME_KEYS: Record<string, ConfigKey> = {
  background: key(
    'css-background',
    null,
    'Any CSS background, including linear-gradient(...)',
  ),
  borderColor: key('color', null, 'Frame border color'),
  borderStyle: key('enum', null, 'Defaults to solid when borderColor is set', [
    'none',
    'solid',
    'dashed',
    'dotted',
    'double',
    'groove',
    'ridge',
    'inset',
    'outset',
  ]),
  borderWidth: key(
    'number',
    null,
    'Border pixels; defaults to 1 when borderColor is set',
  ),
  radius: key('number', null, 'Frame corner radius in pixels'),
  opacity: key('number', null, 'Frame opacity (0–1)'),
  shadowSize: key('enum', 'none', 'Frame shadow; none disables it', [
    'none',
    'sm',
    'md',
    'lg',
  ]),
  overflow: key(
    'enum',
    'hidden',
    'Clip content or allow it outside the frame',
    ['hidden', 'visible'],
  ),
  moveX: key('number', 0, 'Runtime horizontal translation in pixels'),
  moveY: key('number', 0, 'Runtime vertical translation in pixels'),
  rotate: key('number', 0, 'Runtime rotation in degrees'),
  scale: key('number', 1, 'Runtime scale factor'),
  blink: key('boolean', false, 'Enable runtime blinking'),
  blinkPeriodMs: key('number', 1000, 'Runtime blink period in milliseconds'),
  spin: key('boolean', false, 'Runtime continuous spin (fans, motors)'),
  spinPeriodMs: key('number', 2000, 'Runtime time of one spin turn in milliseconds'),
  spinReverse: key('boolean', false, 'Spin counter-clockwise'),
  flipX: key('boolean', false, 'Mirror horizontally'),
  flipY: key('boolean', false, 'Mirror vertically'),
  strokeHidden: key('boolean', false, 'Hide the frame border'),
  autoLayout: key(
    'object',
    null,
    'Container layout {mode:flex|grid,direction,gap,padding,align,justify,wrap,columns,rows}',
  ),
  layoutItem: key(
    'object',
    null,
    'Child sizing and anchors {width,height,grow,minWidth,maxWidth,minHeight,maxHeight,columnSpan,rowSpan,anchorX,anchorY}',
  ),
  strictData: key(
    'boolean',
    false,
    'Require usable tag quality before displaying data or writing',
  ),
  confirm: key('boolean', false, 'Ask operator to confirm a control action'),
  confirmMessage: key('string', null, 'Operator confirmation message'),
  hmiTheme: key('object', null, 'HMI theme token overrides'),
  fills: key(
    'array',
    null,
    'Paint layers over background, top first: {type:solid,color}|{type:linear,angle,stops:[{color,position}]}|{type:radial,shape,centerX,centerY,stops}|{type:image,src,fit:cover|contain|stretch|tile|center}|{type:pattern,pattern:hatch|hatch-reverse|crosshatch|stripes-h|stripes-v|grid|dots,color,spacing,thickness}; each may have hidden,opacity(0-1),blendMode',
  ),
  effects: key(
    'array',
    null,
    'Effects: {type:drop-shadow|inner-shadow,x,y,blur,spread,color}|{type:layer-blur|backdrop-blur,radius}',
  ),
  radiusCorners: key(
    'array',
    null,
    'Per-corner radius [topLeft,topRight,bottomRight,bottomLeft] px; wins over radius',
  ),
  borderSides: key(
    'object',
    null,
    'Border sides drawn {top,right,bottom,left: boolean}; unset = all',
  ),
  textShadow: key('object', null, 'Text shadow/glow {x,y,blur,color}'),
  textTransform: key('enum', null, 'Letter case of the text', [
    'none',
    'uppercase',
    'lowercase',
    'capitalize',
  ]),
  filter: key(
    'object',
    null,
    'Colour filters {grayscale,invert,sepia 0-100; brightness,contrast,saturate 0-200 (100 neutral); hueRotate deg}',
  ),
  blendMode: key(
    'enum',
    null,
    'How the widget mixes with the screen under it',
    [
      'normal',
      'multiply',
      'screen',
      'overlay',
      'darken',
      'lighten',
      'color-dodge',
      'color-burn',
      'hard-light',
      'soft-light',
      'difference',
      'exclusion',
      'hue',
      'saturation',
      'color',
      'luminosity',
    ],
  ),
  clipShape: key('enum', null, 'Clip the widget to a shape', [
    'none',
    'circle',
    'ellipse',
    'hexagon',
    'diamond',
    'triangle',
  ]),
};

export function compactConfigKeys(keys: Record<string, ConfigKey>): string[] {
  return Object.entries(keys).map(
    ([name, definition]) =>
      `${name}:${definition.type}${definition.values ? `=${definition.values.join('|')}` : ''}`,
  );
}
