/**
 * Built-in SVG code icons of the ICON widget (`iconSet: 'svg'`), drawn for
 * this project on a 24×24 grid with `currentColor` strokes, so they follow the
 * widget color. Picking one copies its code into the widget config, where the
 * user can edit it freely.
 */
export const SVG_ICON_CATEGORIES = [
  'general',
  'status',
  'process',
  'electrical',
  'hvac',
  'safety',
  'navigation',
  'data',
] as const
export type SvgIconCategory = (typeof SVG_ICON_CATEGORIES)[number]

export interface SvgIconPreset {
  id: string
  /** English name (asset name, not UI text). */
  title: string
  category: SvgIconCategory
  tags: readonly string[]
  /** Complete SVG code inserted into the widget. */
  svg: string
}

/** Wraps 24×24 line-icon content in the common <svg> element. */
const line = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`

type PresetSource = [id: string, title: string, tags: string, body: string]

const GROUPS: Record<SvgIconCategory, PresetSource[]> = {
  general: [
    ['home', 'Home', 'house main', '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'],
    [
      'settings',
      'Settings',
      'gear cog config',
      '<circle cx="12" cy="12" r="3"/><path d="M12 3l1.5 2.5 2.9-.6.6 2.9 2.5 1.5L18 12l1.5 2.7-2.5 1.5-.6 2.9-2.9-.6L12 21l-1.5-2.5-2.9.6-.6-2.9-2.5-1.5L6 12 4.5 9.3 7 7.8l.6-2.9 2.9.6Z"/>',
    ],
    ['user', 'User', 'person account operator', '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'],
    [
      'users',
      'Users',
      'group team people',
      '<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14a6 6 0 0 1 4 6"/>',
    ],
    ['search', 'Search', 'find magnifier', '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'],
    ['bell', 'Bell', 'notification alert', '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4Z"/><path d="M10 21h4"/>'],
    [
      'calendar',
      'Calendar',
      'date schedule',
      '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    ],
    ['clock', 'Clock', 'time timer', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'],
    [
      'lock',
      'Lock',
      'locked secure',
      '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    ],
    [
      'unlock',
      'Unlock',
      'unlocked open',
      '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
    ],
    ['key', 'Key', 'password access', '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m11 12 9-9M16 7l3 3M14 9l2 2"/>'],
    ['mail', 'Mail', 'email message', '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'],
    ['info', 'Info', 'information', '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>'],
    [
      'help',
      'Help',
      'question support',
      '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.7v.5M12 17v.01"/>',
    ],
    ['star', 'Star', 'favorite', '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3l-5.5 2.9 1-6.2L3 9.6l6.2-.9Z"/>'],
    ['trash', 'Trash', 'delete remove', '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'],
    ['edit', 'Edit', 'pencil write', '<path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="m13 7 4 4"/>'],
    ['save', 'Save', 'disk store', '<path d="M5 3h11l3 3v15H5Z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>'],
    [
      'print',
      'Print',
      'printer report',
      '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7Z"/>',
    ],
    [
      'refresh',
      'Refresh',
      'reload sync',
      '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 3v5h5"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 21v-5h-5"/>',
    ],
  ],
  status: [
    ['check-circle', 'Check circle', 'ok success done', '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>'],
    ['x-circle', 'Cross circle', 'error fail cancel', '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>'],
    ['warning', 'Warning', 'alert caution triangle', '<path d="M12 3 2 20h20Z"/><path d="M12 10v4M12 17v.01"/>'],
    [
      'error-octagon',
      'Error octagon',
      'alarm fault critical',
      '<path d="M8 3h8l5 5v8l-5 5H8l-5-5V8Z"/><path d="M12 8v5M12 16v.01"/>',
    ],
    [
      'alarm-ringing',
      'Alarm ringing',
      'alarm active bell',
      '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4Z"/><path d="M10 21h4M3 6l2-2M21 6l-2-2"/>',
    ],
    ['power', 'Power', 'on off', '<path d="M12 3v9"/><path d="M6.3 6.3a8 8 0 1 0 11.4 0"/>'],
    ['play', 'Play', 'start run', '<path d="M7 4v16l13-8Z"/>'],
    ['pause', 'Pause', 'hold', '<path d="M8 5v14M16 5v14"/>'],
    ['stop', 'Stop', 'halt', '<rect x="5" y="5" width="14" height="14" rx="2"/>'],
    [
      'running',
      'Running',
      'active on dot',
      '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4" fill="currentColor"/>',
    ],
    [
      'wifi',
      'Wi-Fi',
      'wireless connected network',
      '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5v.01"/>',
    ],
    [
      'wifi-off',
      'Wi-Fi off',
      'wireless disconnected offline',
      '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5v.01M3 3l18 18"/>',
    ],
    ['signal', 'Signal', 'strength bars', '<path d="M4 20v-3M9 20v-7M14 20V9M19 20V4"/>'],
    [
      'battery-full',
      'Battery full',
      'charge level',
      '<rect x="2" y="7" width="18" height="10" rx="2"/><path d="M22 11v2M6 10v4M10 10v4M14 10v4"/>',
    ],
    [
      'battery-low',
      'Battery low',
      'charge level empty',
      '<rect x="2" y="7" width="18" height="10" rx="2"/><path d="M22 11v2M6 10v4"/>',
    ],
    [
      'link',
      'Link',
      'connected chain',
      '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    ],
  ],
  process: [
    ['tank', 'Tank', 'vessel storage', '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M5 8h14"/>'],
    [
      'tank-level',
      'Tank level',
      'vessel fill liquid',
      '<path d="M5 13h14v5a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3Z" fill="currentColor" fill-opacity="0.3" stroke="none"/><rect x="5" y="3" width="14" height="18" rx="3"/><path d="M5 13h14"/>',
    ],
    [
      'pump',
      'Pump',
      'centrifugal motor',
      '<circle cx="11" cy="12" r="6"/><path d="M11 6h10v4h-4.6"/><path d="M7 21h8M8.5 17.5 7 21M13.5 17.5 15 21"/>',
    ],
    ['valve', 'Valve', 'open gate', '<path d="M3 7v10l9-5ZM21 7v10l-9-5Z"/><path d="M12 12V5M9 4h6"/>'],
    [
      'valve-closed',
      'Valve closed',
      'shut gate',
      '<path d="M3 7v10l9-5ZM21 7v10l-9-5Z" fill="currentColor"/><path d="M12 12V5M9 4h6"/>',
    ],
    ['pipe', 'Pipe', 'straight line', '<path d="M2 9h20M2 15h20M5 7v10M19 7v10"/>'],
    ['pipe-elbow', 'Pipe elbow', 'bend corner', '<path d="M3 9h7a5 5 0 0 1 5 5v7M3 15h4a2 2 0 0 1 2 2v4"/>'],
    ['pipe-tee', 'Pipe tee', 'junction branch', '<path d="M2 8h20M2 14h7v8M22 14h-7v8"/>'],
    [
      'motor',
      'Motor',
      'drive engine',
      '<rect x="3" y="7" width="14" height="10" rx="2"/><path d="M17 12h4M7 7V5h6v2M6 17v2M14 17v2"/><circle cx="10" cy="12" r="2"/>',
    ],
    [
      'conveyor',
      'Conveyor',
      'belt transport',
      '<rect x="2" y="13" width="20" height="6" rx="3"/><circle cx="5" cy="16" r="1"/><circle cx="12" cy="16" r="1"/><circle cx="19" cy="16" r="1"/><rect x="8" y="6" width="7" height="7"/>',
    ],
    [
      'mixer',
      'Mixer',
      'agitator stirrer',
      '<path d="M5 6v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6"/><path d="M12 2v14M8 14l4 2 4-2"/>',
    ],
    ['filter', 'Filter', 'strainer funnel', '<path d="M3 4h18l-7 8v7l-4 2v-9Z"/>'],
    [
      'heat-exchanger',
      'Heat exchanger',
      'coil heater',
      '<rect x="3" y="6" width="18" height="12" rx="6"/><path d="m6 12 2-3 2 6 2-6 2 6 2-6 2 3"/>',
    ],
    ['flow', 'Flow', 'direction stream', '<path d="M2 12h16M14 8l4 4-4 4M2 6h6M2 18h6"/>'],
    ['gauge', 'Gauge', 'pressure meter dial', '<circle cx="12" cy="13" r="8"/><path d="m12 13 4-4M8 17h8"/>'],
    ['drop', 'Drop', 'water liquid', '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z"/>'],
    [
      'factory',
      'Factory',
      'plant building',
      '<path d="M3 21V10l5 3v-3l5 3v-3l5 3V4h3v17Z"/><path d="M7 17h2M12 17h2"/>',
    ],
    [
      'boiler',
      'Boiler',
      'heater steam',
      '<rect x="5" y="6" width="14" height="15" rx="2"/><path d="M9 3h6M12 3v3M9 15c1-2 2-2 3 0s2 2 3 0"/>',
    ],
    ['silo', 'Silo', 'storage bin', '<path d="M6 21V8a6 4 0 0 1 12 0v13M6 12h12M6 16h12M4 21h16"/>'],
    ['compressor', 'Compressor', 'blower', '<circle cx="12" cy="12" r="8"/><path d="m8 7.5 10 2.5M8 16.5 18 14"/>'],
    [
      'scada-motor-pump',
      'SCADA Motor Pump',
      'pump motor centrifugal scada industrial 3d',
      '<rect x="2" y="19" width="20" height="2" rx="1"/><rect x="13" y="10" width="8" height="7" rx="1"/><path d="M15 10V8h4v2M13 12h8M13 15h8"/><circle cx="7" cy="13" r="4"/><path d="M7 9V5h3v2M1 13h2M11 13h2"/>',
    ],
    [
      'scada-water-tank',
      'SCADA Water Tank',
      'tank water storage cylinder vessel clean',
      '<path d="M5 6a7 3 0 0 1 14 0v14a7 3 0 0 1-14 0Z"/><path d="M5 6a7 3 0 0 0 14 0M12 2v2M8 11h8v7a3 3 0 0 1-3 3h-2a3 3 0 0 1-3-3Z"/><path d="M6 10h1M6 13h1M6 16h1"/>',
    ],
    [
      'scada-water-basin',
      'SCADA Water Basin',
      'basin water reservoir tank raw concrete',
      '<rect x="3" y="5" width="16" height="15" rx="1"/><path d="M2 19h18M6 8v10M5 10h2M5 13h2M5 16h2M6 6h2v2H6Z"/><path d="M19 14h3M21 12v4"/><path d="M8 15c2-1 4 1 6 0s3-1 5 0"/>',
    ],
    [
      'scada-pressure-gauge',
      'SCADA Pressure Gauge',
      'gauge pressure dial meter pt201 pt bar',
      '<circle cx="12" cy="11" r="8"/><path d="M12 19v3M10 22h4M12 11l4-4M8 15a5 5 0 0 1 0-7"/>',
    ],
  ],
  electrical: [
    ['bolt', 'Bolt', 'electric power lightning', '<path d="M13 2 4 14h7l-1 8 9-12h-7Z"/>'],
    ['plug', 'Plug', 'connector power', '<path d="M9 2v5M15 2v5M6 7h12v4a6 6 0 0 1-12 0ZM12 17v5"/>'],
    [
      'battery-charging',
      'Battery charging',
      'charge power',
      '<rect x="2" y="7" width="18" height="10" rx="2"/><path d="M22 11v2M12 8.5 9 12h4l-3 3.5"/>',
    ],
    [
      'switch-open',
      'Switch open',
      'breaker off contact',
      '<path d="M2 16h4M18 16h4m-15.5-1 9-7"/><circle cx="7.5" cy="16" r="1.5"/><circle cx="16.5" cy="16" r="1.5"/>',
    ],
    [
      'switch-closed',
      'Switch closed',
      'breaker on contact',
      '<path d="M2 16h4M18 16h4M9 16h6"/><circle cx="7.5" cy="16" r="1.5"/><circle cx="16.5" cy="16" r="1.5"/>',
    ],
    [
      'transformer',
      'Transformer',
      'substation coil',
      '<circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/><path d="M2 12h2M20 12h2"/>',
    ],
    ['ground', 'Ground', 'earth', '<path d="M12 3v9M5 12h14M8 16h8M11 20h2"/>'],
    ['resistor', 'Resistor', 'resistance', '<path d="M2 12h4l1.5-4 3 8 3-8 3 8 1.5-4h4"/>'],
    [
      'lightbulb',
      'Light bulb',
      'lamp light',
      '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3Z"/>',
    ],
    [
      'solar-panel',
      'Solar panel',
      'pv photovoltaic energy',
      '<path d="M4 4h16l2 10H2Z"/><path d="M3 9h18M9 4l-1 10M15 4l1 10M12 14v5M8 21h8"/>',
    ],
    [
      'wind-turbine',
      'Wind turbine',
      'windmill energy',
      '<path d="M12 10v12M9 22h6"/><circle cx="12" cy="8" r="1.5"/><path d="M12 6.5V2M13.3 8.8l4 2.4M10.7 8.8l-4 2.4"/>',
    ],
    [
      'energy-meter',
      'Energy meter',
      'kwh power meter',
      '<rect x="4" y="3" width="16" height="18" rx="2"/><rect x="7" y="6" width="10" height="5" rx="1"/><path d="m13 13-2 3h3l-2 3"/>',
    ],
    [
      'socket',
      'Socket',
      'outlet',
      '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9 9v3M15 9v3M10 16h4"/>',
    ],
  ],
  hvac: [
    ['thermometer', 'Thermometer', 'temperature', '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0Z"/>'],
    [
      'temperature-high',
      'Temperature high',
      'hot heat up',
      '<path d="M12 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0Z"/><path d="M18 9V3M16 5l2-2 2 2"/>',
    ],
    [
      'temperature-low',
      'Temperature low',
      'cold cool down',
      '<path d="M12 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0Z"/><path d="M18 3v6M16 7l2 2 2-2"/>',
    ],
    [
      'snowflake',
      'Snowflake',
      'cold freeze cooling',
      '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7"/><path d="m9 4 3 2 3-2M9 20l3-2 3 2"/>',
    ],
    [
      'fan',
      'Fan',
      'ventilation blower',
      '<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 1-7 4-7 2 0 3 2 1 4l-3 3M14 12c4 0 7 1 7 4 0 2-2 3-4 1l-3-3M12 14c0 4-1 7-4 7-2 0-3-2-1-4l3-3M10 12c-4 0-7-1-7-4 0-2 2-3 4-1l3 3"/>',
    ],
    [
      'flame',
      'Flame',
      'fire burner heat',
      '<path d="M12 22a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-5 5-5 8a7 7 0 0 0 7 7Z"/>',
    ],
    ['wind', 'Wind', 'air flow', '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h7"/>'],
    [
      'humidity',
      'Humidity',
      'moisture drops',
      '<path d="M8 3s4 4.5 4 7.5a4 4 0 0 1-8 0C4 7.5 8 3 8 3ZM17 10s3 3.3 3 5.5a3 3 0 0 1-6 0c0-2.2 3-5.5 3-5.5Z"/>',
    ],
    [
      'sun',
      'Sun',
      'day light',
      '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    ],
    ['moon', 'Moon', 'night', '<path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5Z"/>'],
    ['cloud', 'Cloud', 'weather', '<path d="M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9Z"/>'],
    [
      'air-conditioner',
      'Air conditioner',
      'ac hvac cooling',
      '<rect x="2" y="4" width="20" height="9" rx="2"/><path d="M6 10h12M7 17l-1 3M12 17v3M17 17l1 3"/>',
    ],
  ],
  safety: [
    ['shield', 'Shield', 'protection security', '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z"/>'],
    [
      'shield-check',
      'Shield check',
      'protected safe',
      '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z"/><path d="m9 12 2 2 4-4"/>',
    ],
    [
      'hard-hat',
      'Hard hat',
      'helmet ppe worker',
      '<path d="M3 17h18v2H3ZM5 17v-3a7 7 0 0 1 14 0v3M10 7.5V11M14 7.5V11"/>',
    ],
    [
      'fire-extinguisher',
      'Fire extinguisher',
      'fire safety',
      '<rect x="8" y="8" width="8" height="13" rx="2"/><path d="M12 8V5M10 5h5l3-2M12 5 8 3"/>',
    ],
    [
      'emergency-stop',
      'Emergency stop',
      'e-stop mushroom button',
      '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2"/>',
    ],
    [
      'no-entry',
      'No entry',
      'forbidden prohibited',
      '<circle cx="12" cy="12" r="9"/><path d="M7 10.5h10v3H7Z" fill="currentColor"/>',
    ],
    [
      'first-aid',
      'First aid',
      'medical kit',
      '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M9 6V4h6v2M12 10v6M9 13h6"/>',
    ],
    [
      'radiation',
      'Radiation',
      'radioactive hazard',
      '<circle cx="12" cy="12" r="1.5"/><path d="M12 9 9 3.8A9 9 0 0 0 4.2 12H10M14 12h5.8A9 9 0 0 0 15 3.8L12 9M13.5 13.5l3 5.2a9 9 0 0 1-9 0l3-5.2"/>',
    ],
    ['high-voltage', 'High voltage', 'danger electric shock', '<path d="M12 3 2 20h20Z"/><path d="m13 9-3 5h4l-3 4"/>'],
    ['exit', 'Exit', 'door leave logout', '<path d="M14 3H5v18h9"/><path d="M10 12h11M17 8l4 4-4 4"/>'],
    [
      'eye',
      'Eye',
      'view watch visible',
      '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    ],
  ],
  navigation: [
    ['arrow-up', 'Arrow up', 'up increase', '<path d="M12 20V4M6 10l6-6 6 6"/>'],
    ['arrow-down', 'Arrow down', 'down decrease', '<path d="M12 4v16M6 14l6 6 6-6"/>'],
    ['arrow-left', 'Arrow left', 'back previous', '<path d="M20 12H4M10 6l-6 6 6 6"/>'],
    ['arrow-right', 'Arrow right', 'next forward', '<path d="M4 12h16M14 6l6 6-6 6"/>'],
    ['chevron-up', 'Chevron up', 'up collapse', '<path d="m6 15 6-6 6 6"/>'],
    ['chevron-down', 'Chevron down', 'down expand', '<path d="m6 9 6 6 6-6"/>'],
    ['chevron-left', 'Chevron left', 'back previous', '<path d="m15 6-6 6 6 6"/>'],
    ['chevron-right', 'Chevron right', 'next forward', '<path d="m9 6 6 6-6 6"/>'],
    ['plus', 'Plus', 'add increase', '<path d="M12 5v14M5 12h14"/>'],
    ['minus', 'Minus', 'remove decrease', '<path d="M5 12h14"/>'],
    ['close', 'Close', 'x cancel', '<path d="M6 6l12 12M18 6 6 18"/>'],
    ['check', 'Check', 'ok confirm tick', '<path d="m5 12 5 5 9-10"/>'],
    ['menu', 'Menu', 'hamburger list', '<path d="M4 6h16M4 12h16M4 18h16"/>'],
    [
      'more',
      'More',
      'dots ellipsis',
      '<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>',
    ],
  ],
  data: [
    ['bar-chart', 'Bar chart', 'graph statistics', '<path d="M3 21h18M5 17v-6M10 17V6M15 17V9M20 17v-4"/>'],
    ['line-chart', 'Line chart', 'trend graph', '<path d="M3 3v18h18"/><path d="m7 15 4-5 3 3 5-6"/>'],
    [
      'pie-chart',
      'Pie chart',
      'share ratio',
      '<path d="M21 12A9 9 0 1 1 12 3v9Z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15Z"/>',
    ],
    ['trend-up', 'Trend up', 'increase rise', '<path d="m3 17 6-6 4 4 8-8M15 7h6v6"/>'],
    ['trend-down', 'Trend down', 'decrease fall', '<path d="m3 7 6 6 4-4 8 8M15 17h6v-6"/>'],
    [
      'database',
      'Database',
      'storage historian',
      '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    ],
    [
      'server',
      'Server',
      'host rack',
      '<rect x="3" y="3" width="18" height="8" rx="2"/><rect x="3" y="13" width="18" height="8" rx="2"/><path d="M7 7h.01M7 17h.01"/>',
    ],
    [
      'plc',
      'PLC',
      'controller cpu chip',
      '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    ],
    [
      'monitor',
      'Monitor',
      'screen display hmi',
      '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    ],
    ['download', 'Download', 'import save', '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>'],
    ['upload', 'Upload', 'export send', '<path d="M12 15V3M7 8l5-5 5 5M4 21h16"/>'],
    [
      'network',
      'Network',
      'topology ethernet',
      '<rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="17" width="6" height="5" rx="1"/><rect x="16" y="17" width="6" height="5" rx="1"/><path d="M12 7v5M5 17v-5h14v5"/>',
    ],
  ],
}

export const SVG_ICON_PRESETS: readonly SvgIconPreset[] = SVG_ICON_CATEGORIES.flatMap((category) =>
  GROUPS[category].map(([id, title, tags, body]) => ({
    id,
    title,
    category,
    tags: tags.split(' '),
    svg: line(body),
  })),
)

export const DEFAULT_SVG_ICON_PRESET = 'gauge'

const PRESET_BY_ID = new Map(SVG_ICON_PRESETS.map((preset) => [preset.id, preset]))

export function svgIconPreset(id: unknown): SvgIconPreset | undefined {
  return typeof id === 'string' ? PRESET_BY_ID.get(id) : undefined
}
