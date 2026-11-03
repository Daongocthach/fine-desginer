#!/usr/bin/env node
/** Node >= 22.18. Run from any directory: node scripts/scada-system/backend-screens.mjs
 * --check validates all six generated designs offline, without credentials or HTTP.
 * Writes only the six allowed screen designs via the versioned API; never SQL.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, dirname } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PROJECT = 'ca5f4f6e-1122-420c-b82f-d21f9943df1a';
const BASE = 'http://localhost:3000/api';
const REF = resolve(ROOT, '.local/scada-ref');
const OVERVIEW = '7a910c4e-2aa8-42bc-90bd-cc83c2ecabbb';
const TEMPLATE = '71aeaf0b-eb74-49ab-bd6e-e2c9fd097947';
const PREFIXES = ['91478b3b-', 'c5cf87a8-', '6ca226d4-', '33182ee4-', '6fb77f1e-'];
const C = { bg: '#081015', sidebar: '#0c151d', card: '#14222d', border: '#213241',
  text: '#F8FAFC', muted: '#a8bbc8', cyan: '#34c6df', green: '#4bd49b', amber: '#f8bc55', red: '#fa7185' };
const { castingSets } = await import(pathToFileURL(resolve(REF, 'projects/aluminium_casting/frontend/data/mockData.ts')));
assert.deepEqual(castingSets.map(s => s.id), ['set-1', 'set-2', 'set-3', 'set-4', 'set-5']);
const targets = ['aluminium_casting', ...castingSets.map((_, i) => `set_${i + 1}`)];
const canonical = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const pos = w => typeof w.position === 'string' ? JSON.parse(w.position) : (w.position ?? w);
const moneyless = n => Number(n).toLocaleString('en-US');
const duration = n => [Math.floor(Math.abs(n) / 3600), Math.floor(Math.abs(n) % 3600 / 60), Math.abs(n) % 60]
  .map(v => String(v).padStart(2, '0')).join(':');
const statusColor = s => /ALARM|OVERDUE|DISCONNECTED/.test(s) ? C.red
  : /WARNING|STOPPED|NOT_COMMISSIONED/.test(s) ? C.amber : C.green;
const action = (name, target) => ({ event: 'CLICK', action: name, ...(target ? { target } : {}), config: {}, sortOrder: 0 });
function uuid(key) {
  const hex = createHash('sha256').update(`${PROJECT}:${key}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
function builder(screenId) {
  const widgets = [];
  function add(type, name, x, y, width, height, config = {}, actions = []) {
    const widget = { id: uuid(`${screenId}:${name}`), name, type, visible: true, locked: false,
      position: { x, y, width, height, rotation: 0, zIndex: widgets.length }, config, actions, bindings: [] };
    widgets.push(widget);
    return widget;
  }
  const text = (name, value, x, y, w, h = 24, size = 15, color = C.text, extra = {}) =>
    add('TEXT', name, x, y, w, h, { text: String(value), fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: size,
      fontWeight: 400, color, align: 'left', verticalAlign: 'middle', wrap: false, ...extra });
  const card = (name, x, y, w, h, background = C.card, borderColor = C.border) =>
    add('PANEL', name, x, y, w, h, { background, borderColor, borderWidth: 1, radius: 8 });
  const badge = (name, value, x, y, w = 150) => {
    card(`${name} badge`, x, y, w, 28, C.sidebar, statusColor(value));
    text(`${name} status`, value.replaceAll('_', ' '), x + 8, y + 2, w - 16, 24, 12, statusColor(value), { fontWeight: 700 });
  };
  function nav(name, label, target, x, y, w, h = 38, extra = {}) {
    return add('NAVIGATION_BUTTON', name, x, y, w, h, { text: label, targetScreenId: target,
      contentAlign: 'start', fontSize: 15, textColor: C.muted, background: 'transparent',
      activeBackground: '#153b48', activeTextColor: C.cyan, activeGlow: false, showIcon: false, ...extra },
    [action('NAVIGATE_SCREEN', target)]);
  }
  return { widgets, add, text, card, badge, nav };
}

/** Clone Sandcore's sidebar hierarchy and styles; insert only Set 1..5 under Aluminium.
 * Positions remain absolute, as in the widget-list adapter. Footer stays anchored at its original Y.
 */
function shell(b, template, ids, current) {
  const source = [...(template.widgets ?? [])].sort((a, b) => (pos(a).zIndex ?? 0) - (pos(b).zIndex ?? 0));
  const sidebarRoot = source.find(w => /sidebar/i.test(w.name) && pos(w).x === 0 && pos(w).width <= 270 && pos(w).height >= 900);
  assert(sidebarRoot, 'Sandcore template has no sidebar root');
  const selected = new Set([sidebarRoot.id]);
  for (let i = 0; i < source.length; i++) {
    for (const w of source) if (selected.has(w.parentWidgetId)) selected.add(w.id);
  }
  const sidebar = source.filter(w => selected.has(w.id) || (pos(w).x < 250 && pos(w).width <= 250));
  const aluminium = sidebar.find(w => w.type === 'NAVIGATION_BUTTON' &&
    (w.config?.targetScreenId === ids.aluminium_casting || canonical(w.config?.text) === 'aluminiumcasting'));
  assert(aluminium, 'Sandcore sidebar has no Aluminium Casting navigation item');
  const anchor = pos(aluminium);
  const next = sidebar.filter(w => w.type === 'NAVIGATION_BUTTON' && pos(w).y > anchor.y)
    .sort((a, b) => pos(a).y - pos(b).y)[0];
  const step = Math.max(anchor.height + 4, next ? pos(next).y - anchor.y : anchor.height + 8);
  const insertAt = next ? pos(next).y : anchor.y + step;
  const shift = step * 5;
  const footer = sidebar.find(w => /footer frame/i.test(w.name));
  const footerTop = footer ? pos(footer).y : 880;
  const navBottom = Math.max(...sidebar.filter(w => w.type === 'NAVIGATION_BUTTON').map(w => pos(w).y + pos(w).height));
  assert(navBottom + shift < footerTop, 'Set navigation would overlap the Sandcore footer');
  const remap = new Map(sidebar.map(w => [w.id, uuid(`${current}:sandcore-sidebar:${w.id}`)]));
  const oldIndicator = sidebar.find(w => /active indicator/i.test(w.name));
  let activeNav;
  for (const w of sidebar) {
    if (w === oldIndicator) continue;
    // Sandcore already supplies the Plant label; no new base navigation is generated.
    const p = { ...pos(w) };
    if (p.y >= insertAt && p.y < footerTop) p.y += shift;
    else if (w.type === 'LINE' && p.width <= 4 && p.y < insertAt && p.y + p.height > insertAt) p.height += shift;
    const config = structuredClone(w.config ?? {});
    const copied = b.add(w.type, w.name, p.x, p.y, p.width, p.height, config);
    copied.id = remap.get(w.id);
    copied.parentWidgetId = remap.get(w.parentWidgetId) ?? null;
    copied.position.rotation = p.rotation ?? 0;
    copied.visible = w.visible !== false;
    copied.locked = w.locked === true;
    if (w.type === 'NAVIGATION_BUTTON') {
      const target = config.targetScreenId || ids[Object.keys(ids).find(key => canonical(key) === canonical(config.text))];
      assert(Object.values(ids).includes(target), `Sidebar ${w.name}: unknown navigation target`);
      const active = target === current;
      if (config.active === true || active) {
        config.textColor = active ? config.activeTextColor ?? '#38bdf8' : aluminium.config.textColor;
        config.background = active ? config.activeBackground ?? '#162333' : aluminium.config.background;
      }
      Object.assign(config, { targetScreenId: target, active });
      copied.actions = [action('NAVIGATE_SCREEN', target)];
      if (active) activeNav = copied;
    }
    if (/sign\s*out|log\s*out/i.test(`${w.name} ${config.text}`)) {
      copied.actions = [action('LOGOUT')];
      delete config.targetScreenId;
    }
  }
  castingSets.forEach((_, i) => {
    const target = ids[`set_${i + 1}`], active = current === target;
    const config = { ...structuredClone(aluminium.config), text: `Set ${i + 1}`, targetScreenId: target, active,
      icon: 'circle', textColor: active ? aluminium.config.activeTextColor ?? '#38bdf8' : aluminium.config.textColor,
      background: active ? aluminium.config.activeBackground ?? '#162333' : aluminium.config.background };
    const added = b.add('NAVIGATION_BUTTON', `Sub Set ${i + 1}`, anchor.x + 12, insertAt + i * step,
      anchor.width - 12, anchor.height, config, [action('NAVIGATE_SCREEN', target)]);
    added.parentWidgetId = remap.get(aluminium.parentWidgetId) ?? null;
    if (active) activeNav = added;
  });
  if (oldIndicator && activeNav) {
    const a = activeNav.position, p = pos(oldIndicator);
    const added = b.add(oldIndicator.type, oldIndicator.name, a.x - 6, a.y, p.width, a.height, structuredClone(oldIndicator.config));
    added.parentWidgetId = activeNav.parentWidgetId;
  }
  assert.equal(b.widgets.filter(w => canonical(w.config.text) === 'plant').length, 1, 'Sidebar must have exactly one Plant label');
  assert.equal(b.widgets.filter(w => w.actions.some(a => a.action === 'LOGOUT')).length, 1, 'Sidebar must have exactly one Sign Out action');
  b.text('Header', 'SCADA SYSTEM  /  WORKSHOP 9', 284, 30, 1150, 24, 13, C.cyan);
}

/** Small Sandcore-shaped fixture for offline checks; live execution always GETs the real screen. */
function checkTemplate(ids) {
  const b = builder('sandcore-fixture');
  const root = b.add('GROUP', 'Sidebar 1', 0, 0, 250, 1080, { background: '#080e16' });
  const add = (type, name, x, y, w, h, config, parent = root.id) => {
    const item = b.add(type, name, x, y, w, h, config);
    item.parentWidgetId = parent;
    return item;
  };
  for (const [text, target, y, x, w, h] of [
    ['Plant', ids.plant, 96, 16, 218, 40], ['Workshop 8', ids.workshop_8, 144, 16, 218, 40],
    ['Battery', ids.battery, 188, 40, 194, 36], ['Workshop 9', ids.workshop_9, 240, 16, 218, 44],
    ['Aluminium Casting', ids.aluminium_casting, 296, 40, 194, 36], ['Sandcore', ids.sandcore, 340, 40, 194, 36],
    ['Security', ids.security, 400, 16, 218, 40],
  ]) add('NAVIGATION_BUTTON', `Nav ${text}`, x, y, w, h, { text, targetScreenId: target,
    active: target === ids.sandcore, textColor: target === ids.sandcore ? '#38bdf8' : '#94a3b8',
    background: target === ids.sandcore ? '#162333' : 'transparent', activeTextColor: '#38bdf8', activeBackground: '#162333', fontSize: 14 });
  add('LINE', 'Nav Tree Line', 32, 188, 2, 200, { stroke: '#1e293b' });
  add('LINE', 'Sidebar Divider', 20, 460, 210, 1, { stroke: '#1e293b' });
  add('RECTANGLE', 'Active Indicator', 34, 340, 3, 36, { background: '#38bdf8' });
  const footer = add('PANEL', 'Sidebar Footer Frame', 12, 880, 226, 184, { background: '#0c1420' });
  add('BUTTON', 'Btn Sign Out', 22, 934, 206, 36, { text: 'Sign Out' }, footer.id);
  add('TEXT', 'Sandcore Page Title', 284, 56, 600, 40, { text: 'Sandcore Overview' }, null);
  return { widgets: b.widgets };
}
function metric(b, name, label, value, note, x, y, w, color = C.text, h = 116) {
  b.card(`${name} card`, x, y, w, h);
  b.text(`${name} label`, label, x + 16, y + 12, w - 32, 24, 14, C.muted);
  b.text(`${name} value`, value, x + 16, y + 40, w - 32, 38, 27, color, { fontWeight: 700, fontFamily: 'Consolas, monospace' });
  if (note) b.text(`${name} note`, note, x + 16, y + 84, w - 32, 22, 12, C.muted);
}
function processNote(set) {
  const supplying = set.furnaces.find(f => f.isSupplying)?.id ?? '--';
  const level = typeof set.liquidLevel === 'number' ? `${set.liquidLevel}%` : '--';
  const note = typeof set.liquidLevelRawMm === 'number' ? `Sensor ${set.liquidLevelRawMm} mm` : 'Level data unavailable';
  return { supplying, level, note };
}
function overview(b, ids) {
  b.text('Eyebrow', 'WORKSHOP 9 - ALUMINIUM CASTING PRODUCTION', 284, 110, 1300, 24, 13, C.cyan);
  b.text('Page title', 'Aluminium Casting Monitoring System', 284, 140, 1260, 44, 32, C.text, { fontWeight: 700 });
  b.text('Subtitle', 'Realtime furnace temperature, mold temperature and machine status monitoring', 284, 188, 1360, 24, 16, C.muted);
  b.badge('Monitoring', 'MOCK SNAPSHOT', 1710, 144, 166);
  const active = castingSets.filter(s => s.status === 'ACTIVE');
  const machines = active.flatMap(s => s.castingMachines);
  const metrics = [['Active sets', `${active.length} / 5`],
    ['Running machines', `${machines.filter(m => m.status === 'RUNNING').length} / 6`],
    ['Supplying furnaces', String(active.flatMap(s => s.furnaces).filter(f => f.isSupplying).length)],
    ['Active alarms', String(machines.filter(m => m.status === 'ALARM').length)]];
  metrics.forEach(([label, value], i) => metric(b, `Summary ${i}`, label, value, '', 284 + i * 402, 232, 390, C.cyan, 86));
  castingSets.forEach((set, i) => {
    const x = 284 + (i % 3) * 536, y = i < 3 ? 338 : 822, w = 520;
    const prefix = set.id;
    b.card(`${prefix} overview`, x, y, w, i < 3 ? 464 : 206);
    b.text(`${prefix} title`, set.name, x + 18, y + 18, 230, 34, 26, C.text, { fontWeight: 700 });
    if (set.status === 'NOT_COMMISSIONED') {
      b.badge(prefix, set.status, x + 18, y + 66, 205);
      b.text(`${prefix} reserved`, 'Equipment and data source have not been configured.', x + 18, y + 108, w - 36, 42, 15, C.muted, { wrap: true });
      b.nav(`${prefix} open`, 'View reserved production set', ids[`set_${i + 1}`], x + 18, y + 160, w - 36);
      return;
    }
    b.badge(prefix, set.connection, x + w - 160, y + 22, 140);
    b.text(`${prefix} protocol`, set.plcType, x + 18, y + 58, w - 36, 24, 13, C.muted);
    const { supplying, level, note } = processNote(set);
    b.text(`${prefix} liquid`, `Active furnace ${supplying}    Level ${level}`, x + 18, y + 98, w - 36, 26, 17, C.cyan);
    b.text(`${prefix} sensor`, note, x + 18, y + 126, w - 36, 20, 12, C.muted);
    b.text(`${prefix} GBF`, `${set.gbf.code}  ·  ${set.gbf.isComplete ? 'Batch complete' : set.gbf.status}`, x + 18, y + 158, w - 36, 25, 17, set.gbf.isComplete ? C.green : C.amber);
    b.text(`${prefix} timer`, `${set.pouring.status === 'OVERDUE' ? 'Pouring overdue' : 'Pouring time left'}  ${duration(set.pouring.remainingSeconds)}`, x + 18, y + 190, w - 36, 28, 19, statusColor(set.pouring.status));
    const fw = (w - 36) / set.furnaces.length;
    set.furnaces.forEach((f, k) => {
      b.card(`${prefix} furnace ${f.id}`, x + 18 + k * fw, y + 232, fw - 8, 64, C.sidebar, f.isSupplying ? C.green : C.border);
      b.text(`${prefix} furnace ${f.id} value`, `${f.id}  ${f.liquidActual.toFixed(1)}°C`, x + 26 + k * fw, y + 249, fw - 24, 26, 18, f.isSupplying ? C.green : C.text);
    });
    set.castingMachines.forEach((m, k) => {
      b.text(`${prefix} machine ${k}`, `${m.name}   ${m.status}   ${m.productCode}`, x + 18, y + 314 + k * 51, w - 36, 24, 14, statusColor(m.status));
      b.text(`${prefix} counter ${k}`, `${moneyless(m.cycleCount)} cycles × ${m.cavityCount} cavities = ${moneyless(m.productionQuantity)} pcs`, x + 18, y + 337 + k * 51, w - 36, 20, 12, C.muted);
    });
    b.nav(`${prefix} open`, `Machines running: ${set.castingMachines.filter(m => m.status === 'RUNNING').length}/2  ·  Open ${set.name}`, ids[`set_${i + 1}`], x + 18, y + 420, w - 36);
  });
}
function furnace(b, f, x, y, w) {
  b.card(`Furnace ${f.id}`, x, y, w, 190, C.card, f.isSupplying ? C.green : C.border);
  b.text(`Furnace ${f.id} title`, f.id, x + 18, y + 12, 160, 32, 24, C.text, { fontWeight: 700 });
  if (f.isSupplying) b.badge(`Furnace ${f.id}`, 'SUPPLYING', x + w - 150, y + 16, 130);
  [['Liquid setting', f.liquidSetting], ['Liquid actual', f.liquidActual],
    ['Heater setting', f.heaterSetting], ['Heater actual', f.heaterActual]].forEach(([label, value], i) => {
    const xx = x + 18 + (i % 2) * (w / 2), yy = y + 58 + Math.floor(i / 2) * 64;
    b.text(`${f.id} ${label} label`, label, xx, yy, w / 2 - 36, 20, 13, C.muted);
    b.text(`${f.id} ${label} value`, `${value.toFixed(1)} °C`, xx, yy + 22, w / 2 - 36, 28, 25, i % 2 ? C.cyan : C.text, { fontWeight: 700 });
  });
}
function machine(b, m, x, y) {
  const w = 796;
  b.card(`${m.id} machine`, x, y, w, 492);
  b.text(`${m.id} heading`, m.name, x + 18, y + 14, 400, 34, 25, C.text, { fontWeight: 700 });
  b.badge(m.id, m.status, x + w - 158, y + 18, 140);
  // Editable native shapes stand in for mold photos (no external assets or broken image URLs).
  b.card(`${m.id} mold plate`, x + 18, y + 66, 234, 152, '#233a49', '#496674');
  for (let i = 0; i < m.cavityCount; i++) {
    const xx = x + 46 + (i % 2) * 96, yy = y + 84 + Math.floor(i / 2) * 55;
    b.add('ELLIPSE', `${m.id} mold cavity ${i}`, xx, yy, 70, 42, { fill: '#081015', stroke: '#7e9cae', background: 'transparent', radius: 100 });
  }
  b.text(`${m.id} mold caption`, `MOLD  ${m.moldId}`, x + 30, y + 192, 200, 22, 13, C.muted);
  b.text(`${m.id} product`, `Product code   ${m.productCode}`, x + 278, y + 66, 490, 28, 20, C.cyan, { fontWeight: 700 });
  b.text(`${m.id} mold ID`, `Mold ID   ${m.moldId}`, x + 278, y + 102, 490, 24, 16, C.muted);
  [['Cycles', moneyless(m.cycleCount)], ['Cavities', m.cavityCount], ['Quantity', `${moneyless(m.productionQuantity)} pcs`]].forEach(([label, value], i) => {
    b.text(`${m.id} ${label}`, label, x + 278 + i * 166, y + 146, 156, 22, 13, C.muted);
    b.text(`${m.id} ${label} value`, value, x + 278 + i * 166, y + 174, 156, 30, i === 2 ? 21 : 25, C.text, { fontWeight: 700 });
  });
  b.text(`${m.id} temperature heading`, 'MOLD TEMPERATURE  ·  °C', x + 18, y + 234, w - 36, 22, 13, C.muted);
  m.temperatures.forEach((point, i) => {
    const xx = x + 18 + (i % 6) * 127, yy = y + 267 + Math.floor(i / 6) * 52;
    b.card(`${m.id} ${point.id} cell`, xx, yy, 118, 44, C.sidebar, statusColor(point.status));
    b.text(`${m.id} ${point.id} reading`, `${point.label} ${point.value.toFixed(1)}°`, xx + 5, yy + 8, 108, 28, 14, statusColor(point.status), { fontFamily: 'Consolas, monospace', fontWeight: 700 });
  });
}
function detail(b, set, ids) {
  b.nav('Project overview', '← Project overview', ids.aluminium_casting, 284, 114, 200);
  b.text('Set title', set.name, 510, 112, 300, 44, 32, C.text, { fontWeight: 700 });
  if (set.status === 'NOT_COMMISSIONED') {
    b.card('Reserved area', 500, 300, 1150, 330);
    b.text('Reserved title', set.name, 550, 345, 1050, 58, 42, C.text, { fontWeight: 700, align: 'center' });
    b.badge('Commissioning', set.status, 970, 430, 220);
    b.text('Reserved explanation', 'This production set is reserved for future implementation.', 550, 480, 1050, 44, 21, C.muted, { align: 'center' });
    b.nav('Back to overview', '← Back to overview', ids.aluminium_casting, 920, 550, 320);
    return;
  }
  b.text('PLC protocol', set.plcType, 900, 114, 550, 28, 15, C.muted);
  b.text('Updated time', `Updated ${set.lastUpdate}  ·  MOCK SNAPSHOT`, 900, 144, 600, 24, 13, C.muted);
  b.badge('Connection', set.connection, 1718, 120, 158);
  const { supplying, level, note } = processNote(set);
  const values = [
    ['Active furnace / liquid level', `${supplying}   ${level}`, note, C.cyan],
    ['GBF batch', set.gbf.code, set.gbf.isComplete ? 'GBF batch complete' : set.gbf.status, set.gbf.isComplete ? C.green : C.amber],
    [set.pouring.status === 'OVERDUE' ? 'Pouring overdue' : 'Pouring time left', duration(set.pouring.remainingSeconds), '4 hour cycle', statusColor(set.pouring.status)],
    ['Machines running', `${set.castingMachines.filter(m => m.status === 'RUNNING').length} / 2`, 'Production state', C.text],
    ['Data quality', 'GOOD', 'Static reference mock data', C.green],
  ];
  values.forEach(([label, value, note, color], i) => metric(b, `KPI ${i}`, label, value, note, 284 + i * 324, 184, 312, color));
  const fw = (1592 - (set.furnaces.length - 1) * 16) / set.furnaces.length;
  set.furnaces.forEach((f, i) => furnace(b, f, 284 + i * (fw + 16), 324, fw));
  set.castingMachines.forEach((m, i) => machine(b, m, 284 + i * 812, 534));
}
function generate(name, id, template, ids) {
  const b = builder(id);
  shell(b, template, ids, id);
  if (name === 'aluminium_casting') overview(b, ids);
  else detail(b, castingSets[Number(name.slice(-1)) - 1], ids);
  validate(b.widgets, ids);
  return b.widgets;
}
function validate(widgets, ids) {
  const unique = new Set(widgets.map(w => w.id));
  assert.equal(unique.size, widgets.length, 'Duplicate widget IDs');
  for (const w of widgets) {
    const p = w.position;
    for (const k of ['x', 'y', 'width', 'height', 'rotation', 'zIndex']) assert(Number.isFinite(p[k]), `${w.name}: invalid ${k}`);
    assert(p.width > 0 && p.height > 0, `${w.name}: invalid dimensions`);
    assert(p.x >= 0 && p.y >= 0 && p.x + p.width <= 1920.01 && p.y + p.height <= 1080.01, `${w.name}: outside canvas`);
    assert(!w.parentWidgetId || unique.has(w.parentWidgetId), `${w.name}: missing parent`);
    assert.equal(w.bindings.length, 0, 'Mock screens must have no tag bindings');
    for (const a of w.actions) {
      assert.equal(a.event, 'CLICK');
      assert(['NAVIGATE_SCREEN', 'LOGOUT'].includes(a.action));
      if (a.action === 'NAVIGATE_SCREEN') assert(Object.values(ids).includes(a.target), `${w.name}: unknown target`);
    }
  }
}

async function main() {
  assert(process.argv.slice(2).every(a => a === '--check'), 'Supported argument: --check');
  if (process.argv.includes('--check')) {
    const names = [...targets, 'plant', 'workshop_8', 'workshop_9', 'battery', 'sandcore', 'security'];
    const ids = Object.fromEntries(names.map(n => [n, n === 'aluminium_casting' ? OVERVIEW : uuid(`fixture:${n}`)]));
    for (const name of targets) {
      const template = checkTemplate(ids), before = structuredClone(template);
      const first = generate(name, ids[name], template, ids), again = generate(name, ids[name], template, ids);
      assert.deepEqual(template, before, 'Source sidebar must remain unchanged');
      assert.deepEqual(first, again, 'Generator must be deterministic');
      const values = first.filter(w => w.name.endsWith('reading'));
      assert.equal(values.length, /set_[123]/.test(name) ? 48 : 0);
      const sidebarItem = text => first.find(w => w.type === 'NAVIGATION_BUTTON' && w.config.text === text);
      const originalPlant = template.widgets.find(w => w.config.text === 'Plant');
      assert.equal(sidebarItem('Plant').position.y, pos(originalPlant).y);
      assert.equal(sidebarItem('Plant').position.x, pos(originalPlant).x);
      assert.equal(sidebarItem('Plant').position.width, pos(originalPlant).width);
      assert.equal(sidebarItem('Plant').config.fontSize, originalPlant.config.fontSize);
      assert.equal(sidebarItem('Set 1').position.y, 340);
      assert.equal(sidebarItem('Set 5').position.y, 516);
      assert.equal(sidebarItem('Sandcore').position.y, 560);
      assert.equal(first.find(w => w.name === 'Sidebar Footer Frame').position.y, 880);
      assert.equal(first.find(w => w.name === 'Btn Sign Out').position.y, 934);
      assert(!first.some(w => w.config.text === 'Sandcore Overview'), 'Do not clone Sandcore page content');
      for (const w of first.filter(w => ['Page title', 'Set title', 'Reserved title'].includes(w.name)))
        assert.equal(w.config.color, '#F8FAFC');
      for (const w of values) assert(w.config.text.length * w.config.fontSize * 0.65 <= w.position.width,
        `${w.name}: temperature text needs more width`);

      console.log(`${name}: ${first.length} widgets (offline frame; saved counts depend on template)`);
    }
    return;
  }
  const creds = JSON.parse(await readFile(resolve(ROOT, '.local/test-designer.json'), 'utf8'));
  assert(typeof creds.username === 'string' && typeof creds.password === 'string', 'Invalid test account file');
  let token;
  async function api(method, path, body) {
    let res;
    try {
      res = await fetch(`${BASE}${path}`, { method, signal: AbortSignal.timeout(30000),
        headers: { 'content-type': 'application/json', origin: 'http://localhost:5173', ...(token ? { authorization: `Bearer ${token}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}) });
    } catch (error) { throw new Error(`${method} ${path}: network failure (${error.cause?.code ?? error.name})`); }
    if (!res.ok) {
      const error = method === 'PUT' ? await res.json().catch(() => ({})) : {};
      const detail = error.message ?? error.error?.message ?? '';
      throw new Error(`${method} ${path}: HTTP ${res.status} ${Array.isArray(detail) ? detail.join('; ') : String(detail).slice(0, 1200)}${res.status === 409 ? ' — design changed; review concurrent edits before re-running' : ''}`);
    }
    const payload = await res.json();
    return payload.data ?? payload;
  }
  const auth = await api('POST', '/auth/login', { username: creds.username, password: creds.password });
  token = auth.accessToken;
  assert(typeof token === 'string' && token.length, 'Login did not return data.accessToken');
  const listing = await api('GET', `/screens?projectId=${PROJECT}`);
  const screens = Array.isArray(listing) ? listing : listing.items;
  assert(Array.isArray(screens), 'Screen list is not an array');
  const ids = {};
  for (const name of [...targets, 'plant', 'workshop_8', 'workshop_9', 'battery', 'sandcore', 'security']) {
    const found = screens.filter(s => canonical(s.name) === canonical(name));
    assert.equal(found.length, 1, `Expected exactly one screen named ${name}`);
    assert.equal(found[0].projectId, PROJECT, `Wrong project for ${name}`);
    ids[name] = found[0].id;
  }
  assert.equal(ids.aluminium_casting, OVERVIEW);
  assert.equal(ids.sandcore, TEMPLATE);
  PREFIXES.forEach((prefix, i) => assert(ids[`set_${i + 1}`].startsWith(prefix), `Unexpected set_${i + 1} ID`));
  const template = await api('GET', `/screens/${TEMPLATE}`);
  assert(template.widgets?.length > 0, 'Sandcore sidebar reference is empty');
  const generated = targets.map(name => ({ name, id: ids[name], widgets: generate(name, ids[name], template, ids) }));
  for (const { name, id, widgets } of generated) {
    const current = await api('GET', `/screens/${id}`);
    assert.equal(current.projectId, PROJECT);
    assert(Number.isInteger(current.designVersion) && current.designVersion >= 1, `${name}: missing designVersion`);
    await api('PUT', `/screens/${id}/design`, { expectedVersion: current.designVersion,
      screen: { width: 1920, height: 1080, background: template.background ?? C.bg }, widgets });
    const saved = await api('GET', `/screens/${id}`);
    assert.equal(saved.widgets?.length, widgets.length, `${name}: persisted count mismatch`);
    assert.deepEqual(new Set(saved.widgets.map(w => w.id)), new Set(widgets.map(w => w.id)), `${name}: persisted IDs mismatch`);
    console.log(`${name}: ${saved.widgets.length} widgets (verified GET; version ${saved.designVersion})`);
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
