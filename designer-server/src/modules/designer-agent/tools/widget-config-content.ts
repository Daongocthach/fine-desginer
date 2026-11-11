import { key, type WidgetConfigCatalog } from './widget-config-schema';

export const CONTENT_CONFIG: Record<string, WidgetConfigCatalog> = {
  TEXT: {
    keys: {
      textSource: key('enum', 'text', 'Text source', [
        'text',
        'viewer',
        'viewerRole',
        'authMessage',
      ]),
      decimals: key('number', 2, 'Decimal places (0\u201310)'),
      text: key('string', null, 'Text'),
      label: key('string', null, 'Label'),
      align: key('enum', 'center', 'Align', ['left', 'center', 'right']),
      verticalAlign: key('enum', 'middle', 'Vertical align', [
        'top',
        'middle',
        'bottom',
        'center',
      ]),
      color: key('color', null, 'Color'),
      textOverflow: key('enum', 'clip', 'Text overflow', [
        'clip',
        'ellipsis',
        'shrink',
        'shrinkToFit',
      ]),
      shrinkToFit: key('boolean', false, 'Shrink to fit'),
      fontFamily: key('string', '', 'Font family'),
      fontSize: key('number', 16, 'Font size'),
      fontWeight: key('number', 400, 'Font weight'),
      fontStyle: key('enum', 'normal', 'Font style', ['normal', 'italic']),
      textDecoration: key('string', null, 'Text decoration'),
      underline: key('boolean', false, 'Underline'),
      strikethrough: key('boolean', false, 'Strikethrough'),
      strike: key('boolean', false, 'Strike'),
      lineHeight: key('number', 1.2, 'Line height'),
      letterSpacing: key('number', 0, 'Letter spacing'),
      wrap: key('boolean', true, 'Wrap'),
    },
    unsupported: ['No textTransform/uppercase: write literal uppercase text.'],
  },
  BUTTON: {
    keys: {
      text: key('string', null, 'Text'),
      label: key('string', null, 'Label'),
      variant: key('enum', 'primary', 'Variant', ['primary', 'secondary']),
      disabled: key('boolean', false, 'Disabled'),
      disabledBackground: key('css-background', null, 'Disabled background'),
      icon: key(
        'string',
        null,
        'Lucide kebab-case icon name (NUMERIC_VALUE also accepts legacy names)',
      ),
      fontSize: key('number', null, 'Font size'),
      align: key('enum', 'center', 'Align', ['left', 'center', 'right']),
      behavior: key('enum', 'click', 'Behavior', ['momentary', 'click']),
      pressValue: key(
        'boolean',
        true,
        'Value written on press; also accepts number or string',
      ),
      releaseValue: key(
        'boolean',
        false,
        'Value written on release; also accepts number or string',
      ),
      textColor: key('color', null, 'Text color'),
      hoverBackground: key('css-background', null, 'Hover background'),
      pressedBackground: key('css-background', null, 'Pressed background'),
      iconPosition: key('enum', 'left', 'Icon position', ['left', 'right']),
      textDecoration: key('string', null, 'Text decoration'),
      underline: key('boolean', false, 'Underline'),
      strikethrough: key('boolean', false, 'Strikethrough'),
      strike: key('boolean', false, 'Strike'),
      fontFamily: key('string', null, 'Font family'),
      fontWeight: key('number', null, 'Font weight'),
      fontStyle: key('enum', 'normal', 'Font style', ['normal', 'italic']),
      lineHeight: key('number', null, 'Line height'),
      letterSpacing: key('number', null, 'Letter spacing'),
    },
    unsupported: [
      'Radius uses frame radius. icon is a lucide kebab-case name; iconPosition is left or right.',
    ],
  },
  IMAGE: {
    keys: {
      states: key(
        'array',
        [],
        'Image states [{value,src,alt?}]; exact text match on value',
      ),
      value: key(
        'string',
        null,
        'State selector; string, number or boolean matched as text',
      ),
      src: key('string', null, 'Src'),
      alt: key('string', null, 'Alt'),
      objectFit: key('enum', 'contain', 'Object fit', [
        'contain',
        'cover',
        'fill',
        'none',
      ]),
      objectPosition: key('enum', 'center', 'Object position', [
        'center',
        'top',
        'bottom',
        'left',
        'right',
      ]),
    },
    unsupported: [],
  },
  RECTANGLE: {
    keys: {
      stroke: key('color', '#475569', 'Inner shape stroke'),
      fill: key('color', 'transparent', 'Inner shape fill'),
      fillLevel: key('number', null, 'Fill percentage, clamped to 0\u2013100'),
      fillLevelColor: key('color', '#3b82f6', 'Level fill color'),
      fillDirection: key('enum', 'up', 'Fill direction', ['up', 'right']),
    },
    unsupported: [
      'Inner stroke is fixed at 1px and inner radius at 4px. Use frame radius/borderWidth; set stroke transparent to hide the inner stroke.',
    ],
  },
  ELLIPSE: {
    keys: {
      stroke: key('color', '#475569', 'Inner shape stroke'),
      fill: key('color', 'transparent', 'Inner shape fill'),
      fillLevel: key('number', null, 'Fill percentage, clamped to 0\u2013100'),
      fillLevelColor: key('color', '#3b82f6', 'Level fill color'),
      fillDirection: key('enum', 'up', 'Fill direction', ['up', 'right']),
    },
    unsupported: ['Inner stroke is fixed at 1px; use frame borderWidth.'],
  },
  TRIANGLE: {
    keys: {
      stroke: key('color', '#475569', 'Inner shape stroke'),
      fill: key('color', 'transparent', 'Inner shape fill'),
      fillLevel: key('number', null, 'Fill percentage, clamped to 0\u2013100'),
      fillLevelColor: key('color', '#3b82f6', 'Level fill color'),
      fillDirection: key('enum', 'up', 'Fill direction', ['up', 'right']),
    },
    unsupported: ['Inner stroke is fixed at 1px.'],
  },
  LINE: {
    keys: {
      stroke: key('color', '#475569', 'Inner shape stroke'),
      strokeWidth: key('number', 2, 'Stroke width'),
    },
    unsupported: [],
  },
  PANEL: {
    keys: {
      titleColor: key('color', null, 'Title color'),
      dividerColor: key('color', null, 'Divider color'),
      title: key('string', null, 'Title'),
      titleIcon: key('string', null, 'Title icon'),
      headerExtra: key('string', null, 'Header extra'),
      viewAll: key('object', null, 'Header link object {label:string}'),
      viewAllScreenId: key('string', null, 'View all screen id'),
      titleFontSize: key('number', null, 'Title font size'),
      titleIconColor: key('color', null, 'Title icon color'),
      headerExtraIcon: key('string', null, 'Header extra icon'),
      viewAllColor: key('color', null, 'View all color'),
      headerPadding: key('number', null, 'Header padding'),
      description: key('string', null, 'Description'),
      titleFontWeight: key('number', null, 'Title font weight'),
      titleUppercase: key('boolean', false, 'Title uppercase'),
      headerExtraColor: key('color', null, 'Header extra color'),
    },
    unsupported: [
      'No badge/badgeColor: use a child TEXT widget or headerExtra.',
    ],
  },
  POPUP: {
    keys: {
      title: key('string', null, 'Title'),
    },
    unsupported: [],
  },
  HTML: {
    keys: {
      htmlSource: key('string', null, 'Html source'),
      htmlFileName: key('string', null, 'Html file name'),
      htmlTagRefs: key(
        'array',
        [],
        'Structured entries; inspect the widget property schema for entry fields',
      ),
    },
    unsupported: [],
  },
  LANGUAGE_SELECTOR: {
    keys: {
      color: key('color', null, 'Color'),
      iconSize: key('number', 22, 'Icon size'),
    },
    unsupported: [],
  },
  SCREEN_CONTAINER: {
    keys: {
      pages: key(
        'array',
        [],
        'Up to 50 entries {value, screenId, label?, tagMap?}; value is matched against the page value after normalization',
      ),
      defaultScreenId: key(
        'string',
        null,
        'Screen id shown when no page value matches; null leaves the frame empty',
      ),
      page: key(
        'string',
        null,
        'Static page value used when the page property is not bound, and for the design preview',
      ),
      fit: key('enum', 'contain', 'How the embedded screen fits the frame', [
        'none',
        'contain',
        'stretch',
      ]),
      background: key('css-background', 'transparent', 'Frame background'),
    },
    unsupported: [],
  },
};
