#!/usr/bin/env node
/** Node >= 22.18. Run: node scripts/scada-system/frontend-overview-screens.mjs [--check]
 * Builds overview screens for plant, workshop_8, and workshop_9 in FINE Designer project SCADA_SYSTEM.
 * Follows PlantOverviewPage and WorkshopOverviewPage from scada-ref.
 * Writes ONLY via PUT /api/screens/:id/design using SaveScreenDesignDto; never SQL.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PROJECT = 'ca5f4f6e-1122-420c-b82f-d21f9943df1a';
const BASE = 'http://localhost:3000/api';
const TARGET_IDS = {
  plant: 'f175c062-b8c1-4be3-8cac-cd2339b9413a',
  workshop_8: '6f9ef45a-aaef-474b-8910-617d79899144',
  workshop_9: '6558f480-a652-43b5-821f-a1be8cc8eb9a',
};
const ALL_SCREEN_NAMES = [
  'plant', 'workshop_8', 'workshop_9', 'battery',
  'aluminium_casting', 'sandcore', 'security',
  'set_1', 'set_2', 'set_3', 'set_4', 'set_5',
];
const C = {
  bg: '#0A111A', sidebar: '#080e16', card: '#0e1724', cardHeader: '#162334',
  border: '#1e293b', borderMuted: '#172334', text: '#FFFFFF',
  textMuted: '#94a3b8', textDim: '#64748b', cyan: '#38bdf8', green: '#34d399',
  amber: '#f59e0b', red: '#f87171', blue: '#0284c7',
};

const canonical = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const action = (name, target) => ({
  event: 'CLICK', action: name, ...(target ? { target } : {}), config: {}, sortOrder: 0,
});

function uuid(key) {
  const hex = createHash('sha256').update(`${PROJECT}:${key}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function statusColor(s) {
  if (/ALARM|LOCKED|FAULT|ERROR|DISCONNECTED/.test(s)) return C.red;
  if (/WARNING|STOPPED|NOT_COMMISSIONED|PARTIAL|DEVELOPMENT/.test(s)) return C.amber;
  if (/RUNNING|ACTIVE|CONNECTED|ONLINE|GOOD|ENABLED/.test(s)) return C.green;
  return C.textMuted;
}

function statusBg(s) {
  if (/ALARM|LOCKED|FAULT|ERROR|DISCONNECTED/.test(s)) return '#2d1419';
  if (/WARNING|STOPPED|NOT_COMMISSIONED|PARTIAL|DEVELOPMENT/.test(s)) return '#2d2112';
  if (/RUNNING|ACTIVE|CONNECTED|ONLINE|GOOD|ENABLED/.test(s)) return '#0c2720';
  return '#162334';
}

function builder(screenId) {
  const widgets = [];
  function add(type, name, x, y, width, height, config = {}, actions = [], parentWidgetId = null) {
    const widget = {
      id: uuid(`${screenId}:${name}`), name, type, parentWidgetId, visible: true, locked: false,
      position: { x, y, width, height, rotation: 0, zIndex: widgets.length + 1 },
      config, actions, bindings: [],
    };
    widgets.push(widget);
    return widget;
  }
  const text = (name, val, x, y, w, h = 24, size = 14, color = C.text, extra = {}, parent = null) =>
    add('TEXT', name, x, y, w, h, {
      text: String(val), fontFamily: 'Inter', fontSize: size, fontWeight: 400,
      color, align: 'left', verticalAlign: 'middle', wrap: false, ...extra,
    }, [], parent);

  const card = (name, x, y, w, h, bg = C.card, border = C.border, radius = 8, parent = null) =>
    add('RECTANGLE', name, x, y, w, h, { background: bg, borderColor: border, borderWidth: 1, radius }, [], parent);

  const badge = (name, val, x, y, w = 150, h = 28, parent = null) => {
    const col = statusColor(val), bg = statusBg(val);
    card(`${name} badge bg`, x, y, w, h, bg, col, 6, parent);
    text(`${name} badge text`, val.replaceAll('_', ' '), x, y, w, h, 12, col,
      { fontWeight: 700, align: 'center', verticalAlign: 'middle' }, parent);
  };

  const nav = (name, label, target, x, y, w, h = 36, extra = {}, parent = null) =>
    add('NAVIGATION_BUTTON', name, x, y, w, h, {
      text: label, targetScreenId: target, contentAlign: 'start', fontSize: 14,
      textColor: C.textMuted, background: 'transparent', activeBackground: '#162333',
      activeTextColor: C.cyan, radius: 6, ...extra,
    }, [action('NAVIGATE_SCREEN', target)], parent);

  const metric = (name, label, value, x, y, w, color = C.text, h = 86) => {
    card(`${name} card`, x, y, w, h);
    text(`${name} label`, label, x + 16, y + 12, w - 32, 20, 13, C.textMuted);
    text(`${name} value`, value, x + 16, y + 36, w - 32, 38, 28, color, { fontWeight: 700 });
  };

  return { widgets, add, text, card, badge, nav, metric };
}

function shell(b, ids, current) {
  const sidebarGroup = b.add('GROUP', 'Sidebar 1', 0, 0, 250, 1080, {
    background: C.sidebar, borderColor: C.borderMuted, borderWidth: 1,
  });
  const sid = sidebarGroup.id;
  b.add('IMAGE', 'Logo Finepro', 20, 20, 210, 56, {
    src: '/images/finepro-automation-logo-dark.png', objectFit: 'contain', background: 'transparent',
  }, [], sid);

  const isPlant = current === ids.plant;
  b.nav('Nav Plant', 'Plant', ids.plant, 16, 96, 218, 40, {
    icon: 'layout-grid', active: isPlant, textColor: isPlant ? C.cyan : C.textMuted, background: isPlant ? '#162333' : 'transparent',
  }, sid);

  const isWs8 = current === ids.workshop_8;
  b.nav('Nav Workshop 8', 'Workshop 8', ids.workshop_8, 16, 144, 218, 40, {
    icon: 'factory', active: isWs8, textColor: isWs8 ? C.cyan : C.textMuted, background: isWs8 ? '#162333' : 'transparent',
  }, sid);

  b.nav('Sub Battery', 'Battery', ids.battery, 40, 188, 194, 36, { icon: 'boxes' }, sid);

  const isWs9 = current === ids.workshop_9;
  b.nav('Nav Workshop 9', 'Workshop 9', ids.workshop_9, 16, 240, 218, 44, {
    icon: 'factory', active: isWs9, textColor: isWs9 ? C.cyan : C.textMuted, background: isWs9 ? '#162333' : 'transparent',
  }, sid);

  b.nav('Sub Aluminium Casting', 'Aluminium Casting', ids.aluminium_casting, 40, 296, 194, 36, { icon: 'boxes' }, sid);
  b.nav('Sub Sandcore', 'Sandcore', ids.sandcore, 40, 340, 194, 36, { icon: 'boxes' }, sid);

  b.nav('Nav Security', 'Security', ids.security, 16, 400, 218, 40, { icon: 'shield-check' }, sid);

  b.add('LINE', 'Nav Tree Line', 32, 188, 2, 200, { stroke: C.border, strokeWidth: 1.5 }, [], sid);
  b.add('LINE', 'Sidebar Divider', 20, 460, 210, 1, { stroke: C.border, strokeWidth: 1 }, [], sid);

  if (isPlant) b.card('Active Indicator', 16, 98, 4, 36, C.cyan, C.cyan, 1, sid);
  if (isWs8) b.card('Active Indicator', 16, 146, 4, 36, C.cyan, C.cyan, 1, sid);
  if (isWs9) b.card('Active Indicator', 16, 244, 4, 36, C.cyan, C.cyan, 1, sid);

  const footerPanel = b.add('PANEL', 'Sidebar Footer Frame', 12, 880, 226, 184, {
    radius: 8, padding: 10, background: '#0c1420', borderColor: '#1c2936', borderWidth: 1,
  }, [], sid);
  const fid = footerPanel.id;

  b.add('ICON', 'Icon Shield Admin', 22, 894, 18, 18, { icon: 'shield-check', color: C.textMuted }, [], fid);
  b.text('User Name', '', 44, 893, 100, 20, 11, '#f1f5f9', { fontWeight: 600, textSource: 'viewer' }, fid);
  b.text('User Role Badge', '', 144, 893, 86, 20, 10, C.green, { fontWeight: 700, align: 'right', textSource: 'viewerRole' }, fid);
  b.add('LINE', 'Footer Divider', 22, 922, 206, 1, { stroke: '#1c2936', strokeWidth: 1 }, [], fid);

  b.add('BUTTON', 'Btn Sign Out', 22, 934, 206, 36, {
    icon: 'log-out', text: 'Sign Out', radius: 6, variant: 'outline', fontSize: 13,
    textColor: '#e2e8f0', background: '#111d2e', fontWeight: 600, borderColor: '#22344d', borderWidth: 1,
  }, [action('LOGOUT')], fid);

  b.add('ICON', 'Icon SQL', 22, 986, 16, 16, { icon: 'database', color: C.textMuted }, [], fid);
  b.text('Label SQL', 'SQL Server', 44, 984, 110, 20, 12, C.textMuted, {}, fid);
  b.text('Status SQL Online', 'Online', 160, 984, 68, 20, 12, C.green, { fontWeight: 600, align: 'right' }, fid);

  b.add('ICON', 'Icon Backend', 22, 1018, 16, 16, { icon: 'activity', color: C.textMuted }, [], fid);
  b.text('Label Backend', 'Backend', 44, 1016, 110, 20, 12, C.textMuted, {}, fid);
  b.text('Status FastAPI', 'FastAPI', 160, 1016, 68, 20, 12, C.green, { fontWeight: 600, align: 'right' }, fid);
}

function buildPlant(b, ids) {
  b.text('Page Eyebrow', 'PLANT OVERVIEW', 284, 30, 400, 22, 12, C.cyan, { fontWeight: 700 });
  b.text('Page Title', 'FINEPRO Factory', 284, 54, 700, 42, 32, C.text, { fontWeight: 700 });
  b.text('Page Subtitle', 'Select a workshop to view its SCADA projects', 284, 96, 700, 22, 15, C.textMuted);
  b.badge('Plant Online Badge', 'PLATFORM_ONLINE', 1718, 54, 160);

  b.metric('KPI Workshops', 'Workshops', '2', 284, 134, 380, C.cyan);
  b.metric('KPI Projects', 'SCADA projects', '3', 684, 134, 380, C.text);
  b.metric('KPI Running', 'Running projects', '2', 1084, 134, 380, C.green);
  b.metric('KPI Alarms', 'Active alarms', '2', 1484, 134, 380, C.red);

  const workshops = [
    {
      name: 'Workshop 8', target: ids.workshop_8,
      desc: 'Battery production and auxiliary SCADA systems area',
      projects: 1, running: 0, status: 'WORKSHOP_ONLINE',
      summary: '1 project · 0 running · Phase 2 integration planned',
    },
    {
      name: 'Workshop 9', target: ids.workshop_9,
      desc: 'Casting and core production SCADA systems area',
      projects: 2, running: 2, status: 'WORKSHOP_ONLINE',
      summary: '2 projects · 2 running · Aluminium casting & Sandcore active',
    },
  ];

  workshops.forEach((ws, i) => {
    const x = 284 + i * 802, y = 246, w = 784, h = 420;
    b.card(`${ws.name} Card`, x, y, w, h, C.card, C.border, 10);
    b.text(`${ws.name} Eyebrow`, 'WORKSHOP', x + 24, y + 24, 200, 20, 12, C.cyan, { fontWeight: 700 });
    b.text(`${ws.name} Title`, ws.name, x + 24, y + 46, 360, 36, 26, C.text, { fontWeight: 700 });
    b.badge(`${ws.name} Status`, ws.status, x + w - 180, y + 24, 156);
    b.text(`${ws.name} Desc`, ws.desc, x + 24, y + 90, w - 48, 44, 15, C.textMuted, { wrap: true });

    b.card(`${ws.name} Stats Box 1`, x + 24, y + 154, (w - 64) / 2, 80, C.sidebar, C.border, 8);
    b.text(`${ws.name} Stat 1 Lbl`, 'SCADA Projects', x + 40, y + 168, 200, 20, 13, C.textMuted);
    b.text(`${ws.name} Stat 1 Val`, `${ws.projects} Projects`, x + 40, y + 192, 200, 30, 22, C.cyan, { fontWeight: 700 });

    b.card(`${ws.name} Stats Box 2`, x + 36 + (w - 64) / 2, y + 154, (w - 64) / 2, 80, C.sidebar, C.border, 8);
    b.text(`${ws.name} Stat 2 Lbl`, 'Running State', x + 52 + (w - 64) / 2, y + 168, 200, 20, 13, C.textMuted);
    b.text(`${ws.name} Stat 2 Val`, `${ws.running} Running`, x + 52 + (w - 64) / 2, y + 192, 200, 30, 22, ws.running > 0 ? C.green : C.amber, { fontWeight: 700 });

    b.card(`${ws.name} Scope Box`, x + 24, y + 250, w - 48, 60, C.sidebar, C.border, 6);
    b.text(`${ws.name} Scope Text`, ws.summary, x + 40, y + 268, w - 80, 24, 14, C.textDim);

    b.nav(`${ws.name} Open Nav`, `Open ${ws.name} Overview →`, ws.target, x + 24, y + 334, w - 48, 50, {
      background: '#162333', textColor: C.cyan, fontSize: 16, fontWeight: 600, contentAlign: 'center',
    });
  });

  b.card('Campus Info Frame', 284, 696, 1586, 110, C.sidebar, C.border, 8);
  b.text('Campus Info Title', 'Production Campus · SCADA Supervisory Platform', 310, 716, 600, 24, 16, C.text, { fontWeight: 700 });
  b.text('Campus Info Desc', 'Realtime industrial telemetry across all manufacturing workshops. Access control and role permissions managed centrally.', 310, 746, 1100, 24, 13, C.textMuted);
}

function buildWorkshop8(b, ids) {
  b.nav('Breadcrumb Back', '← Plant overview', ids.plant, 284, 26, 180, 28, {
    textColor: C.cyan, fontSize: 13, background: 'transparent',
  });
  b.text('Page Eyebrow', 'WORKSHOP OVERVIEW', 284, 56, 300, 20, 12, C.cyan, { fontWeight: 700 });
  b.text('Page Title', 'Workshop 8', 284, 76, 500, 40, 30, C.text, { fontWeight: 700 });
  b.text('Page Subtitle', 'Battery production and auxiliary SCADA systems area', 284, 118, 700, 22, 15, C.textMuted);
  b.badge('Workshop Online', 'WORKSHOP_ONLINE', 1718, 76, 160);

  b.metric('KPI WS8 Proj', 'SCADA projects', '1', 284, 154, 380, C.cyan);
  b.metric('KPI WS8 Run', 'Running', '0', 684, 154, 380, C.textMuted);
  b.metric('KPI WS8 Dev', 'In development', '1', 1084, 154, 380, C.amber);
  b.metric('KPI WS8 Alarms', 'Active alarms', '0', 1484, 154, 380, C.green);

  const bx = 284, by = 266, bw = 784, bh = 360;
  b.card('Battery Project Card', bx, by, bw, bh, C.card, C.border, 10);
  b.text('Battery Tag', 'SCADA PROJECT', bx + 24, by + 24, 200, 20, 12, C.cyan, { fontWeight: 700 });
  b.text('Battery Title', 'Battery', bx + 24, by + 46, 300, 36, 26, C.text, { fontWeight: 700 });
  b.badge('Battery Status', 'NOT_COMMISSIONED', bx + bw - 180, by + 24, 156);
  b.text('Battery Desc', 'Battery SCADA project reserved for future implementation', bx + 24, by + 92, bw - 48, 40, 15, C.textMuted);

  const stats = [['0 active sets', C.textMuted], ['0 total sets', C.textMuted], ['0 alarms', C.green]];
  stats.forEach(([val, col], si) => {
    const sw = (bw - 64) / 3, sx = bx + 24 + si * (sw + 8);
    b.card(`Battery Stat Box ${si}`, sx, by + 148, sw, 64, C.sidebar, C.border, 6);
    b.text(`Battery Stat Val ${si}`, val, sx + 8, by + 168, sw - 16, 24, 14, col, { fontWeight: 700, align: 'center' });
  });

  b.nav('Open Battery Nav', 'Open Battery SCADA →', ids.battery, bx + 24, by + 244, bw - 48, 48, {
    background: '#162333', textColor: C.cyan, fontSize: 15, fontWeight: 600, contentAlign: 'center',
  });

  const ix = 1086, iy = 266, iw = 784, ih = 360;
  b.card('WS8 Info Card', ix, iy, iw, ih, C.card, C.border, 10);
  b.text('WS8 Info Eyebrow', 'WORKSHOP CAPABILITY', ix + 24, iy + 24, 260, 20, 12, C.cyan, { fontWeight: 700 });
  b.text('WS8 Info Title', 'Battery & Power Storage', ix + 24, iy + 46, 500, 36, 24, C.text, { fontWeight: 700 });
  b.text('WS8 Info Desc', 'Dedicated production line for industrial energy storage and battery packs. Instrumentation and automation hardware are staged for commissioning.', ix + 24, iy + 92, iw - 48, 50, 14, C.textMuted, { wrap: true });

  const specs = [
    ['Planned Sets', '4 Assembly Stations'], ['Telemetry', 'Modbus TCP / OPC UA'],
    ['Commissioning', 'Phase 2 (2027)'], ['Safety System', 'SIL-2 Certified'],
  ];
  specs.forEach(([k, v], si) => {
    const colIdx = si % 2, rowIdx = Math.floor(si / 2);
    const sx = ix + 24 + colIdx * 370, sy = iy + 160 + rowIdx * 64, sw = 354;
    b.card(`WS8 Spec ${si}`, sx, sy, sw, 52, C.sidebar, C.border, 6);
    b.text(`WS8 Spec K ${si}`, k, sx + 14, sy + 8, sw - 28, 16, 11, C.textDim);
    b.text(`WS8 Spec V ${si}`, v, sx + 14, sy + 24, sw - 28, 20, 14, C.text, { fontWeight: 600 });
  });
}

function buildWorkshop9(b, ids) {
  b.nav('Breadcrumb Back', '← Plant overview', ids.plant, 284, 26, 180, 28, {
    textColor: C.cyan, fontSize: 13, background: 'transparent',
  });
  b.text('Page Eyebrow', 'WORKSHOP OVERVIEW', 284, 56, 300, 20, 12, C.cyan, { fontWeight: 700 });
  b.text('Page Title', 'Workshop 9', 284, 76, 500, 40, 30, C.text, { fontWeight: 700 });
  b.text('Page Subtitle', 'Casting and core production SCADA systems area', 284, 118, 700, 22, 15, C.textMuted);
  b.badge('Workshop Online', 'WORKSHOP_ONLINE', 1718, 76, 160);

  b.metric('KPI WS9 Proj', 'SCADA projects', '2', 284, 154, 380, C.cyan);
  b.metric('KPI WS9 Run', 'Running', '2', 684, 154, 380, C.green);
  b.metric('KPI WS9 Dev', 'In development', '0', 1084, 154, 380, C.textMuted);
  b.metric('KPI WS9 Alarms', 'Active alarms', '2', 1484, 154, 380, C.red);

  const projects = [
    {
      name: 'Aluminium Casting', tag: 'SCADA PROJECT', status: 'RUNNING', target: ids.aluminium_casting,
      desc: 'Realtime monitoring for aluminium casting sets',
      stats: [['3 active sets', C.green], ['5 total sets', C.text], ['1 alarms', C.red]],
    },
    {
      name: 'Sandcore', tag: 'SCADA PROJECT', status: 'RUNNING', target: ids.sandcore,
      desc: 'Realtime sand core machine and mold temperature monitoring',
      stats: [['3 active sets', C.green], ['4 total sets', C.text], ['1 alarms', C.red]],
    },
  ];

  projects.forEach((pj, i) => {
    const x = 284 + i * 802, y = 266, w = 784, h = 360;
    b.card(`${pj.name} Card`, x, y, w, h, C.card, C.border, 10);
    b.text(`${pj.name} Tag`, pj.tag, x + 24, y + 24, 200, 20, 12, C.cyan, { fontWeight: 700 });
    b.text(`${pj.name} Title`, pj.name, x + 24, y + 46, 360, 36, 26, C.text, { fontWeight: 700 });
    b.badge(`${pj.name} Status`, pj.status, x + w - 180, y + 24, 156);
    b.text(`${pj.name} Desc`, pj.desc, x + 24, y + 92, w - 48, 40, 15, C.textMuted);

    pj.stats.forEach(([val, col], si) => {
      const sw = (w - 64) / 3, sx = x + 24 + si * (sw + 8);
      b.card(`${pj.name} Stat Box ${si}`, sx, y + 148, sw, 64, C.sidebar, C.border, 6);
      b.text(`${pj.name} Stat Val ${si}`, val, sx + 8, y + 168, sw - 16, 24, 14, col, { fontWeight: 700, align: 'center' });
    });

    b.nav(`${pj.name} Open Nav`, `Open ${pj.name} Project →`, pj.target, x + 24, y + 244, w - 48, 48, {
      background: '#162333', textColor: C.cyan, fontSize: 15, fontWeight: 600, contentAlign: 'center',
    });
  });

  b.card('WS9 Telemetry Summary Bar', 284, 656, 1586, 110, C.sidebar, C.border, 8);
  b.text('WS9 Telemetry Title', 'Workshop 9 Production Lines Live Telemetry', 310, 674, 600, 24, 16, C.text, { fontWeight: 700 });
  b.text('WS9 Telemetry Desc', 'Furnace temperature and pouring cycle tracking · Sand core mold temperature matrices T01-T16 connected via Modbus TCP.', 310, 704, 1100, 24, 13, C.textMuted);
}

function generate(name, id, ids) {
  const b = builder(id);
  shell(b, ids, id);
  if (name === 'plant') buildPlant(b, ids);
  else if (name === 'workshop_8') buildWorkshop8(b, ids);
  else if (name === 'workshop_9') buildWorkshop9(b, ids);
  validate(b.widgets, ids);
  return b.widgets;
}

function validate(widgets, ids) {
  const unique = new Set(widgets.map((w) => w.id));
  assert.equal(unique.size, widgets.length, 'Duplicate widget IDs');
  for (const w of widgets) {
    const p = w.position;
    for (const k of ['x', 'y', 'width', 'height', 'rotation', 'zIndex']) {
      assert(Number.isFinite(p[k]), `${w.name}: invalid ${k}`);
    }
    assert(p.width > 0 && p.height > 0, `${w.name}: invalid dimensions`);
    assert(p.x >= 0 && p.y >= 0 && p.x + p.width <= 1920.01 && p.y + p.height <= 1080.01, `${w.name}: outside canvas`);
    assert(!w.parentWidgetId || unique.has(w.parentWidgetId), `${w.name}: missing parent ${w.parentWidgetId}`);
    assert.equal(w.bindings.length, 0, 'Mock screens must have no tag bindings');
    for (const a of w.actions) {
      assert.equal(a.event, 'CLICK');
      assert(['NAVIGATE_SCREEN', 'LOGOUT'].includes(a.action));
      if (a.action === 'NAVIGATE_SCREEN') {
        assert(Object.values(ids).includes(a.target), `${w.name}: unknown target ${a.target}`);
      }
    }
  }
}

async function main() {
  const isCheck = process.argv.includes('--check');
  if (isCheck) {
    const mockIds = { ...TARGET_IDS };
    ALL_SCREEN_NAMES.forEach((n) => { if (!mockIds[n]) mockIds[n] = uuid(`fixture:${n}`); });
    for (const name of Object.keys(TARGET_IDS)) {
      const first = generate(name, mockIds[name], mockIds);
      const second = generate(name, mockIds[name], mockIds);
      assert.deepEqual(first, second, 'Generator must be deterministic');
      console.log(`${name}: ${first.length} widgets (offline validation passed)`);
    }
    return;
  }

  const creds = JSON.parse(await readFile(resolve(ROOT, '.local/test-designer.json'), 'utf8'));
  assert(typeof creds.username === 'string' && typeof creds.password === 'string', 'Invalid test account file');

  let token;
  async function api(method, path, body) {
    let res;
    try {
      res = await fetch(`${BASE}${path}`, {
        method, signal: AbortSignal.timeout(30000),
        headers: {
          'content-type': 'application/json', origin: 'http://localhost:5173',
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch (error) {
      throw new Error(`${method} ${path}: network failure (${error.cause?.code ?? error.name})`);
    }
    if (!res.ok) {
      throw new Error(`${method} ${path}: HTTP ${res.status}${res.status === 409 ? ' — conflict; retry after reload' : ''}`);
    }
    const payload = await res.json();
    return payload.data ?? payload;
  }

  const auth = await api('POST', '/auth/login', { username: creds.username, password: creds.password });
  token = auth.accessToken;
  assert(typeof token === 'string' && token.length, 'Login did not return accessToken');

  const listing = await api('GET', `/screens?projectId=${PROJECT}`);
  const screens = Array.isArray(listing) ? listing : listing.items;
  assert(Array.isArray(screens), 'Screen list is not an array');

  const ids = {};
  for (const name of ALL_SCREEN_NAMES) {
    const found = screens.filter((s) => canonical(s.name) === canonical(name));
    assert.equal(found.length, 1, `Expected exactly one screen named ${name}`);
    assert.equal(found[0].projectId, PROJECT, `Wrong project for ${name}`);
    ids[name] = found[0].id;
  }
  for (const [targetName, targetId] of Object.entries(TARGET_IDS)) {
    assert.equal(ids[targetName], targetId, `Mismatch for ${targetName} screen ID`);
  }

  const targetScreens = Object.keys(TARGET_IDS).map((name) => ({
    name, id: ids[name], widgets: generate(name, ids[name], ids),
  }));

  for (const { name, id, widgets } of targetScreens) {
    const current = await api('GET', `/screens/${id}`);
    assert.equal(current.projectId, PROJECT);
    assert(Number.isInteger(current.designVersion) && current.designVersion >= 1, `${name}: missing designVersion`);

    await api('PUT', `/screens/${id}/design`, {
      expectedVersion: current.designVersion,
      screen: { width: 1920, height: 1080, background: C.bg },
      widgets,
    });

    const saved = await api('GET', `/screens/${id}`);
    assert.equal(saved.widgets?.length, widgets.length, `${name}: persisted widget count mismatch`);
    assert.deepEqual(new Set(saved.widgets.map((w) => w.id)), new Set(widgets.map((w) => w.id)), `${name}: persisted widget IDs mismatch`);
    console.log(`${name}: ${saved.widgets.length} widgets (verified GET; designVersion ${saved.designVersion})`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
