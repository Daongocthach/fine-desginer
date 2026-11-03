#!/usr/bin/env node
/** Node >= 22.18. Run: node scripts/scada-system/frontend-screens.mjs [--check]
 * Builds mock screens for sandcore, battery, and security in FINE Designer project SCADA_SYSTEM.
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
  battery: '91066b4b-db59-4eab-9e15-b2e65df0253c',
  sandcore: '71aeaf0b-eb74-49ab-bd6e-e2c9fd097947',
  security: '3520ac45-7616-46e3-9533-9ddca345e18e',
};
const ALL_SCREEN_NAMES = [
  'plant', 'workshop_8', 'workshop_9', 'battery',
  'aluminium_casting', 'sandcore', 'security',
  'set_1', 'set_2', 'set_3', 'set_4', 'set_5',
];
const C = {
  bg: '#0A111A', sidebar: '#080e16', card: '#0e1724', cardRow: '#101a27', cardHeader: '#162334',
  border: '#1e293b', borderRow: '#1a293c', borderMuted: '#172334', text: '#FFFFFF',
  textMuted: '#94a3b8', textDim: '#64748b', cyan: '#38bdf8', green: '#34d399',
  amber: '#f59e0b', red: '#f87171', blue: '#0284c7', purple: '#818cf8',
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
  if (/WARNING|STOPPED|NOT_COMMISSIONED|PARTIAL/.test(s)) return C.amber;
  if (/RUNNING|ACTIVE|CONNECTED|ONLINE|GOOD|ENABLED/.test(s)) return C.green;
  return C.textMuted;
}

function statusBg(s) {
  if (/ALARM|LOCKED|FAULT|ERROR|DISCONNECTED/.test(s)) return '#2d1419';
  if (/WARNING|STOPPED|NOT_COMMISSIONED|PARTIAL/.test(s)) return '#2d2112';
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

  const badge = (name, val, x, y, w = 140, h = 28, parent = null) => {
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

  b.nav('Nav Plant', 'Plant', ids.plant, 16, 96, 218, 40, { icon: 'layout-grid' }, sid);
  b.nav('Nav Workshop 8', 'Workshop 8', ids.workshop_8, 16, 144, 218, 40, { icon: 'factory' }, sid);
  const isBattery = current === ids.battery;
  b.nav('Sub Battery', 'Battery', ids.battery, 40, 188, 194, 36, {
    icon: 'boxes', active: isBattery, textColor: isBattery ? C.cyan : C.textMuted, background: isBattery ? '#162333' : 'transparent',
  }, sid);

  b.nav('Nav Workshop 9', 'Workshop 9', ids.workshop_9, 16, 240, 218, 44, { icon: 'factory' }, sid);
  b.nav('Sub Aluminium Casting', 'Aluminium Casting', ids.aluminium_casting, 40, 296, 194, 36, { icon: 'boxes' }, sid);
  const isSandcore = current === ids.sandcore;
  b.nav('Sub Sandcore', 'Sandcore', ids.sandcore, 40, 340, 194, 36, {
    icon: 'boxes', active: isSandcore, textColor: isSandcore ? C.cyan : C.textMuted, background: isSandcore ? '#162333' : 'transparent',
  }, sid);

  const isSecurity = current === ids.security;
  b.nav('Nav Security', 'Security', ids.security, 16, 400, 218, 40, {
    icon: 'shield-check', active: isSecurity, textColor: isSecurity ? C.cyan : C.textMuted, background: isSecurity ? '#162333' : 'transparent',
  }, sid);

  b.add('LINE', 'Nav Tree Line', 32, 188, 2, 200, { stroke: C.border, strokeWidth: 1.5 }, [], sid);
  b.add('LINE', 'Sidebar Divider', 20, 460, 210, 1, { stroke: C.border, strokeWidth: 1 }, [], sid);

  if (isBattery) b.card('Active Indicator', 34, 188, 3, 36, C.cyan, C.cyan, 1, sid);
  if (isSandcore) b.card('Active Indicator', 34, 340, 3, 36, C.cyan, C.cyan, 1, sid);
  if (isSecurity) b.card('Active Indicator', 16, 402, 4, 36, C.cyan, C.cyan, 1, sid);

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

function buildBattery(b, ids) {
  b.text('Breadcrumb Back', '← Workshop 8 / Battery', 284, 30, 300, 24, 13, C.cyan);
  b.text('Page Title', 'Battery Production Line', 284, 58, 800, 40, 30, C.text, { fontWeight: 700 });
  b.text('Page Subtitle', 'High voltage battery pack assembly & cell testing line', 284, 98, 800, 22, 15, C.textMuted);
  b.badge('Project State', 'NOT_COMMISSIONED', 1718, 58, 160);

  b.metric('KPI Sets', 'Total sets planned', '0 Sets', 284, 136, 380, C.cyan);
  b.metric('KPI Active', 'Commissioned sets', '0 Sets', 684, 136, 380, C.textMuted);
  b.metric('KPI Alarms', 'Active alarms', '0 Alarms', 1084, 136, 380, C.textMuted);
  b.metric('KPI Integration', 'Telemetry status', 'RESERVED', 1484, 136, 380, C.amber);

  const cx = 580, cy = 250, cw = 980, ch = 480;
  b.card('Empty State Panel', cx, cy, cw, ch, C.card, C.border, 12);
  b.text('Empty Eyebrow', 'SCADA PROJECT', cx, cy + 48, cw, 24, 14, C.cyan, { align: 'center', fontWeight: 700 });
  b.text('Empty Title', 'Battery', cx, cy + 80, cw, 52, 42, C.text, { align: 'center', fontWeight: 700 });
  b.badge('Empty Commissioning', 'NOT_COMMISSIONED', cx + (cw - 220) / 2, cy + 144, 220, 32);
  b.text('Empty Description', 'Battery SCADA project reserved for future implementation.', cx + 40, cy + 196, cw - 80, 28, 16, C.textMuted, { align: 'center' });
  b.text('Empty Note', 'Equipment telemetry and Modbus/OPC UA data points have not been commissioned.', cx + 40, cy + 226, cw - 80, 24, 13, C.textDim, { align: 'center' });

  b.card('Specs Box', cx + 140, cy + 276, cw - 280, 90, C.sidebar, C.border, 8);
  b.text('Spec 1 Label', 'Target Workshop', cx + 160, cy + 290, 200, 20, 12, C.textDim);
  b.text('Spec 1 Value', 'Workshop 8', cx + 160, cy + 314, 200, 26, 17, C.text, { fontWeight: 600 });
  b.text('Spec 2 Label', 'Planned Protocol', cx + 390, cy + 290, 200, 20, 12, C.textDim);
  b.text('Spec 2 Value', 'Modbus TCP / OPC UA', cx + 390, cy + 314, 200, 26, 17, C.cyan, { fontWeight: 600 });
  b.text('Spec 3 Label', 'Deployment Phase', cx + 640, cy + 290, 180, 20, 12, C.textDim);
  b.text('Spec 3 Value', 'Phase 2 (2027)', cx + 640, cy + 314, 180, 26, 17, C.amber, { fontWeight: 600 });

  b.nav('Back Link', '← Back to Workshop 8 Overview', ids.workshop_8, cx + (cw - 300) / 2, cy + 396, 300, 44, {
    background: '#162333', textColor: C.cyan, fontSize: 15, contentAlign: 'center',
  });
}

function buildSecurity(b, ids) {
  b.text('Breadcrumb', 'SECURITY ADMINISTRATION', 284, 30, 400, 24, 12, C.cyan, { fontWeight: 700 });
  b.text('Page Title', 'User Access Control', 284, 56, 600, 40, 30, C.text, { fontWeight: 700 });
  b.text('Page Subtitle', 'Manage operator accounts, roles, and access status', 284, 96, 600, 22, 14, C.textMuted);
  b.badge('Security Pill', 'RBAC_ENABLED', 1720, 56, 158);

  b.metric('KPI Total Users', 'Total accounts', '3', 284, 134, 380, C.text);
  b.metric('KPI Active Users', 'Active accounts', '3', 684, 134, 380, C.green);
  b.metric('KPI Locked Users', 'Locked accounts', '0', 1084, 134, 380, C.textMuted);
  b.metric('KPI Roles', 'Available roles', '3', 1484, 134, 380, C.cyan);

  const tx = 284, ty = 238, tw = 1586, th = 790;
  b.card('Workspace Frame', tx, ty, tw, th, C.card, C.border, 10);
  b.text('Toolbar Title', 'User Management', tx + 24, ty + 20, 400, 28, 20, C.text, { fontWeight: 700 });
  b.text('Toolbar Subtitle', 'Accounts are authenticated by the central SCADA security service.', tx + 24, ty + 48, 600, 20, 13, C.textMuted);

  b.card('Search Box', tx + tw - 420, ty + 22, 240, 38, C.sidebar, C.border, 6);
  b.text('Search Placeholder', 'Search users...', tx + tw - 404, ty + 29, 210, 24, 13, C.textDim);
  b.add('BUTTON', 'Btn Create User', tx + tw - 164, ty + 22, 140, 38, {
    text: '+ Create User', background: C.blue, textColor: '#ffffff', fontSize: 14, fontWeight: 600, radius: 6,
  });

  b.card('Table Header Bar', tx + 24, ty + 84, tw - 48, 38, C.sidebar, C.border, 6);
  const cols = [
    ['User', 44, 320], ['Employee Code', 380, 240], ['Role', 640, 200],
    ['Status', 860, 160], ['Last sign-in', 1040, 240], ['Actions', 1320, 180],
  ];
  cols.forEach(([label, offset, width]) => {
    b.text(`TH ${label}`, label, tx + offset, ty + 91, width, 24, 13, C.textMuted, { fontWeight: 600 });
  });

  const users = [
    { name: 'Supervisor', user: '@supervisor', emp: 'EMP-010', dept: 'Automation · Plant', role: 'SUPERVISOR', status: 'ACTIVE', login: '04 Nov 2026, 06:15' },
    { name: 'Operator', user: '@operator', emp: 'EMP-024', dept: 'Production · Workshop 8', role: 'OPERATOR', status: 'ACTIVE', login: '04 Nov 2026, 05:45' },
    { name: 'Viewer', user: '@viewer', emp: 'EMP-088', dept: 'Quality · Workshop 9', role: 'VIEWER', status: 'ACTIVE', login: '03 Nov 2026, 17:30' },
  ];

  users.forEach((u, i) => {
    const ry = ty + 134 + i * 110, rw = tw - 48;
    b.card(`Row ${i} Bg`, tx + 24, ry, rw, 98, C.cardRow, C.borderRow, 6);
    b.text(`Row ${i} Name`, u.name, tx + 44, ry + 16, 320, 26, 16, C.text, { fontWeight: 700 });
    b.text(`Row ${i} User`, u.user, tx + 44, ry + 44, 320, 22, 13, C.textMuted);
    b.text(`Row ${i} Emp`, u.emp, tx + 380, ry + 16, 240, 26, 15, C.text, { fontWeight: 600 });
    b.text(`Row ${i} Dept`, u.dept, tx + 380, ry + 44, 240, 22, 13, C.textMuted);
    b.badge(`Row ${i} Role`, u.role, tx + 640, ry + 24, 150, 30);
    b.badge(`Row ${i} Status`, u.status, tx + 860, ry + 24, 120, 30);
    b.text(`Row ${i} Login`, u.login, tx + 1040, ry + 26, 240, 26, 14, C.text);
    b.add('BUTTON', `Row ${i} Edit`, tx + 1320, ry + 22, 100, 34, {
      text: 'Edit User', background: '#162334', textColor: C.cyan, fontSize: 13, radius: 6, borderColor: C.border, borderWidth: 1,
    });
  });

  b.text('Footer Table Note', 'Showing 3 of 3 registered SCADA runtime accounts · Centralized authentication enforced.', tx + 24, ty + th - 40, tw - 48, 24, 13, C.textDim);
}

function buildSandcore(b, ids) {
  b.text('Breadcrumb', 'WORKSHOP 9  /  SANDCORE PRODUCTION', 284, 30, 400, 24, 12, C.cyan, { fontWeight: 700 });
  b.text('Page Title', 'Sandcore Overview', 284, 56, 600, 40, 30, C.text, { fontWeight: 700 });
  b.text('Page Subtitle', 'Machine state · active product · installed mold · realtime mold temperatures', 284, 96, 700, 22, 14, C.textMuted);
  b.badge('Monitoring State', 'LIVE_MONITORING', 1718, 56, 160);

  b.metric('KPI Connected', 'Connected sets', '3 / 4', 284, 134, 380, C.cyan);
  b.metric('KPI Machines', 'Running machines', '2 / 4', 684, 134, 380, C.green);
  b.metric('KPI Temp Sets', 'Temperature sets', '4 Sets', 1084, 134, 380, C.text);
  b.metric('KPI Alarms', 'Active alarms', '1 Alarm', 1484, 134, 380, C.red);

  const sets = [
    { name: 'SET 1', mc: 'S-MC1-AL', status: 'RUNNING', conn: 'CONNECTED', product: 'A2512110', mold: '---', zones: [{ label: 'MOLD TEMPERATURE', count: 16, start: 1, base: 194.5 }] },
    { name: 'SET 2', mc: 'S-MC2-AL', status: 'STOPPED', conn: 'CONNECTED', product: 'A2512110', mold: '---', zones: [{ label: 'MOLD TEMPERATURE', count: 16, start: 1, base: 188.0, nodata: [8, 16] }] },
    { name: 'SET 3', mc: 'S-MC3-AL', status: 'ALARM', conn: 'DISCONNECTED', product: 'A2512110', mold: '---', zones: [
      { label: 'LEFT MOLD', count: 8, start: 17, base: 185.0 },
      { label: 'RIGHT MOLD', count: 8, start: 1, base: 191.0, alarm: [4] },
    ] },
    { name: 'SET 4', mc: 'S-MC4-AL', status: 'RUNNING', conn: 'CONNECTED', product: 'A2512110', mold: '---', zones: [
      { label: 'LEFT MOLD', count: 8, start: 17, base: 196.2 },
      { label: 'RIGHT MOLD', count: 8, start: 1, base: 189.4 },
    ] },
  ];

  sets.forEach((set, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 284 + col * 802, y = 236 + row * 398, w = 784, h = 384;
    b.card(`${set.name} Card`, x, y, w, h, C.card, C.border, 10);
    b.text(`${set.name} Eyebrow`, 'PRODUCTION AREA', x + 20, y + 16, 200, 18, 11, C.cyan, { fontWeight: 700 });
    b.text(`${set.name} Title`, set.name, x + 20, y + 34, 200, 32, 22, C.text, { fontWeight: 700 });
    b.badge(`${set.name} Conn`, set.conn, x + w - 168, y + 20, 148);

    b.card(`${set.name} Machine Box`, x + 20, y + 74, 230, 48, C.sidebar, C.border, 6);
    b.text(`${set.name} Machine Lbl`, 'SAND CORE MACHINE', x + 28, y + 78, 214, 16, 10, C.textMuted);
    b.text(`${set.name} Machine Val`, set.mc, x + 28, y + 96, 110, 22, 15, C.text, { fontWeight: 700 });
    b.badge(`${set.name} Machine Status`, set.status, x + 144, y + 84, 98, 28);

    b.card(`${set.name} Product Box`, x + 262, y + 74, 230, 48, C.sidebar, C.border, 6);
    b.text(`${set.name} Product Lbl`, 'PRODUCT CODE', x + 270, y + 78, 214, 16, 10, C.textMuted);
    b.text(`${set.name} Product Val`, set.product, x + 270, y + 96, 214, 22, 15, C.cyan, { fontWeight: 700 });

    b.card(`${set.name} Mold Box`, x + 504, y + 74, w - 524, 48, C.sidebar, C.border, 6);
    b.text(`${set.name} Mold Lbl`, 'INSTALLED MOLD', x + 512, y + 78, 180, 16, 10, C.textMuted);
    b.text(`${set.name} Mold Val`, set.mold, x + 512, y + 96, 180, 22, 15, C.text, { fontWeight: 700 });

    if (set.zones.length === 1) {
      const z = set.zones[0];
      b.text(`${set.name} Zone Title`, `${z.label} (°C)`, x + 20, y + 134, w - 40, 20, 12, C.textMuted, { fontWeight: 600 });
      for (let p = 0; p < z.count; p++) {
        const pointNum = z.start + p, tag = `T${String(pointNum).padStart(2, '0')}`;
        const isNoData = z.nodata?.includes(p + 1);
        const val = isNoData ? 'NO DATA' : (z.base + (p * 3.7) % 14 - 4).toFixed(1);
        const colIdx = p % 8, rowIdx = Math.floor(p / 8);
        const cellX = x + 20 + colIdx * 93, cellY = y + 162 + rowIdx * 96;
        b.card(`${set.name} ${tag} Cell`, cellX, cellY, 86, 82, C.sidebar, isNoData ? C.border : C.borderMuted, 6);
        b.text(`${set.name} ${tag} Lbl`, tag, cellX + 8, cellY + 8, 70, 18, 12, C.textMuted);
        b.text(`${set.name} ${tag} Val`, val, cellX + 6, cellY + 36, 74, 26, isNoData ? 12 : 16,
          isNoData ? C.textDim : C.green, { fontWeight: 700, align: 'center' });
      }
    } else {
      set.zones.forEach((z, zi) => {
        const zx = x + 20 + zi * 378, zw = 366;
        b.text(`${set.name} Zone ${zi} Title`, `${z.label} (°C)`, zx, y + 134, zw, 20, 12, C.textMuted, { fontWeight: 600 });
        for (let p = 0; p < z.count; p++) {
          const pointNum = z.start + p, tag = `T${String(pointNum).padStart(2, '0')}`;
          const isAlarm = z.alarm?.includes(p + 1);
          const val = isAlarm ? '224.8' : (z.base + (p * 2.3) % 11 - 3).toFixed(1);
          const colIdx = p % 4, rowIdx = Math.floor(p / 4);
          const cellX = zx + colIdx * 90, cellY = y + 162 + rowIdx * 96;
          b.card(`${set.name} ${tag} Cell`, cellX, cellY, 84, 82, C.sidebar, isAlarm ? C.red : C.borderMuted, 6);
          b.text(`${set.name} ${tag} Lbl`, tag, cellX + 8, cellY + 8, 68, 18, 12, isAlarm ? C.red : C.textMuted);
          b.text(`${set.name} ${tag} Val`, val, cellX + 4, cellY + 36, 76, 26, 16,
            isAlarm ? C.red : C.green, { fontWeight: 700, align: 'center' });
        }
      });
    }
  });
}

function generate(name, id, ids) {
  const b = builder(id);
  shell(b, ids, id);
  if (name === 'battery') buildBattery(b, ids);
  else if (name === 'security') buildSecurity(b, ids);
  else if (name === 'sandcore') buildSandcore(b, ids);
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
