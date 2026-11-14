import { BadRequestException } from '@nestjs/common';
import { isHexColor, isHSL, isRgbColor } from 'class-validator';

export interface PopupScreenConfig {
  title?: string;
  closeOnBackdrop?: boolean;
  backdropColor?: string;
  position?: 'center' | { x: number; y: number };
}

const COLOR_NAMES = new Set(
  `aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen transparent currentcolor`.split(
    ' ',
  ),
);

function isCssColor(value: string): boolean {
  const color = value.trim().toLowerCase();
  const compact = color.replace(/\s+/g, '');
  if (
    COLOR_NAMES.has(color) ||
    isHexColor(color) ||
    isHSL(compact) ||
    isRgbColor(compact, true) ||
    isRgbColor(compact)
  )
    return true;
  // Modern CSS color functions with numeric channels and optional alpha.
  const channel = String.raw`[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:%|deg|grad|rad|turn)?`;
  const channels = `${channel}\\s+${channel}\\s+${channel}(?:\\s*\\/\\s*${channel})?`;
  return (
    new RegExp(
      `^(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\\(\\s*${channels}\\s*\\)$`,
    ).test(color) ||
    new RegExp(
      `^color\\(\\s*(?:srgb|srgb-linear|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz|xyz-d50|xyz-d65)\\s+${channels}\\s*\\)$`,
    ).test(color)
  );
}

export function assertPopupScreenConfig(
  config: Record<string, unknown> | undefined,
): void {
  if (config?.popup === undefined) return;
  const popup = config.popup;
  if (!popup || typeof popup !== 'object' || Array.isArray(popup))
    throw new BadRequestException('config.popup must be an object');
  const data = popup as Record<string, unknown>;
  if (
    Object.keys(data).some(
      (key) =>
        !['title', 'closeOnBackdrop', 'backdropColor', 'position'].includes(
          key,
        ),
    )
  )
    throw new BadRequestException('config.popup contains an unknown property');
  if (
    data.title !== undefined &&
    (typeof data.title !== 'string' || data.title.length > 200)
  )
    throw new BadRequestException(
      'config.popup.title must be a string of at most 200 characters',
    );
  if (
    data.closeOnBackdrop !== undefined &&
    typeof data.closeOnBackdrop !== 'boolean'
  )
    throw new BadRequestException(
      'config.popup.closeOnBackdrop must be boolean',
    );
  if (
    data.backdropColor !== undefined &&
    (typeof data.backdropColor !== 'string' || !isCssColor(data.backdropColor))
  )
    throw new BadRequestException(
      'config.popup.backdropColor must be a CSS color',
    );
  const position = data.position;
  if (position === undefined || position === 'center') return;
  if (!position || typeof position !== 'object' || Array.isArray(position))
    throw new BadRequestException(
      'config.popup.position must be center or { x, y }',
    );
  const point = position as Record<string, unknown>;
  if (
    Object.keys(point).some((key) => !['x', 'y'].includes(key)) ||
    typeof point.x !== 'number' ||
    !Number.isFinite(point.x) ||
    typeof point.y !== 'number' ||
    !Number.isFinite(point.y)
  )
    throw new BadRequestException(
      'config.popup.position must contain finite x and y coordinates',
    );
}
