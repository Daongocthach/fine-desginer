#!/usr/bin/env node
/**
 * AC Set 1-3: adds the furnace card row under the KPI row and moves the two
 * machine cards down (header +114, temperature grid rows 113px high).
 * Node >= 22. HTTP only, idempotent: a second run reports "already applied".
 *   node scripts/scada-system/ac-set-furnace-row.mjs [--screen "AC Set 3"]  apply
 *   node scripts/scada-system/ac-set-furnace-row.mjs --check [dump.json ...]  offline checks
 *     (no files: built-in synthetic layout; with files: GET-shaped screen dumps)
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'http://localhost:3000/api';
const ORIGIN = 'http://localhost:5173';

export const SCREENS = [
  { name: 'AC Set 1', id: '67d30746-169e-4f82-84eb-57b0ec6bedc5', slots: [282, 821, 1361], width: 529, furnaces: ['AA', 'AB', 'AC'] },
  { name: 'AC Set 2', id: '72627dc5-32fe-45e3-bf3a-87b44775b8ba', slots: [282, 821, 1361], width: 529, furnaces: ['BA', 'BB', 'BC'] },
  { name: 'AC Set 3', id: '0c6b20d4-4179-4636-a746-7ebae28e8b58', slots: [282, 1091], width: 799, furnaces: ['C', 'D'] },
];

const ROW = { y: 160, h: 114 };            // furnace row
const CARD_Y = 282, CARD_H = 794;          // machine cards after the move (bottom 1076)
const HEADER_SHIFT = 114;                  // header items of the machine cards
const OLD_ROW_H = 141.9, NEW_ROW_H = 113;  // temperature grid cells
const NEW_ROW_TOPS = [595, 713, 831, 950];
const BOTTOM = 1076;
const LABEL = { size: 13, y: 211, h: 16 };  // cell labels (Liquid/Heater setting/actual)
const FONT = '"Segoe UI", Arial, sans-serif';
const MONO = 'Consolas, monospace';
const CELLS = [
  ['liquidSetting', 'Liquid setting', true],
  ['liquidActual', 'Liquid actual', false],
  ['heaterSetting', 'Heater setting', true],
  ['heaterActual', 'Heater actual', false],
];

const round = v => Math.round(v * 1000) / 1000;
const isCard = w => /^machineCard\d*$/.test(w.name);
// New furnace-row names: furnaceAA, furnaceAA_title, furnaceC_liquidSettingCell ... (not furnaceChamber).
const FURNACE_ROW_NAME = /^furnace[A-Z]{1,2}(?:_|$)/;
const isFurnace = w => FURNACE_ROW_NAME.test(w.name);
// Machine area: everything under the KPI row between the two card columns.
const inMachineArea = w => !isFurnace(w) && w.y >= ROW.y - 0.5 && w.y < BOTTOM &&
  w.x >= 281.5 && w.x < 1890;

function textConfig(text, over = {}) {
  return { text, wrap: false, align: 'left', color: 'rgb(238, 244, 248)', opacity: 1, fontSize: 11,
    fontFamily: FONT, fontWeight: 400, lineHeight: 1, letterSpacing: 0, verticalAlign: 'top', ...over };
}
function boxConfig(background, borderColor, radius, borderWidth = 1) {
  return { fill: background, radius, stroke: 'transparent', opacity: 1, background, shadowSize: 'none',
    borderColor, borderStyle: 'solid', borderWidth };
}

/** Furnace widgets of one slot, in the flat GET shape. zIndex is assigned by the caller. */
function furnaceWidgets(letter, x, width, makeId) {
  const out = [];
  const add = (name, type, [wx, wy, ww, wh], config) => out.push({ id: makeId(), name, type,
    parentWidgetId: null, x: wx, y: wy, width: ww, height: wh, rotation: 0, zIndex: 0,
    visible: true, locked: false, config, bindings: [], actions: [] });
  add(`furnace${letter}`, 'RECTANGLE', [x, ROW.y, width, ROW.h], boxConfig('rgb(20, 34, 45)', 'rgb(33, 50, 65)', 8));
  add(`furnace${letter}_title`, 'TEXT', [x + 11, 174, 120, 26],
    textConfig(letter, { fontSize: 21, fontWeight: 900, lineHeight: 1 }));
  const cellW = (width - 22 - 15) / 4;
  for (const [key, label, setting] of CELLS) {
    const cx = x + 11 + CELLS.findIndex(c => c[0] === key) * (cellW + 5);
    const valueColor = setting ? 'rgb(238, 244, 248)' : 'rgb(243, 164, 108)';
    add(`furnace${letter}_${key}Cell`, 'RECTANGLE', [cx, 205, cellW, 59],
      boxConfig('rgb(11, 24, 34)', 'transparent', 7, 0));
    add(`furnace${letter}_${key}Label`, 'TEXT', [cx + 8, LABEL.y, cellW - 16, LABEL.h],
      textConfig(label, { fontSize: LABEL.size, fontWeight: 700, lineHeight: 1.2,
        color: setting ? 'rgb(171, 192, 207)' : 'rgb(243, 164, 108)' }));
    add(`furnace${letter}_${key}Value`, 'TEXT', [cx + 8, 233, 60, 30],
      textConfig('--', { fontSize: 30, fontWeight: 900, fontFamily: MONO, color: valueColor }));
    add(`furnace${letter}_${key}Unit`, 'TEXT', [cx + 44, 246, 24, 14],
      textConfig('°C', { fontSize: 11, fontWeight: 900,
        color: setting ? 'rgb(158, 180, 194)' : 'rgb(240, 160, 102)' }));
  }
  return out;
}

/** 'none' (not started), 'applied' (complete), or throws on a partial state. */
function appliedStatus(widgets, spec) {
  const names = new Set(widgets.map(w => w.name));
  const expected = spec.furnaces.flatMap((letter, i) =>
    furnaceWidgets(letter, spec.slots[i], spec.width, () => '').map(w => w.name));
  const present = expected.filter(n => names.has(n)).length;
  const cards = widgets.filter(isCard);
  assert.equal(cards.length, 2, `${spec.name}: expected 2 machine cards, found ${cards.length}`);
  const cardsMoved = cards.every(w => Math.abs(w.y - CARD_Y) < 0.5);
  if (present === 0 && !cardsMoved) return 'none';
  if (present === expected.length && cardsMoved) return 'applied';
  throw new Error(`${spec.name}: partial state (${present}/${expected.length} furnace widgets, ` +
    `cards at y=${cards.map(w => w.y).join(',')}); fix by hand, not by this script`);
}

/**
 * Pure plan: returns the complete widget list after the change.
 * changed=false when the screen already has the furnace row and moved cards.
 */
export function planFurnaceRow(widgets, spec, makeId = randomUUID) {
  if (appliedStatus(widgets, spec) === 'applied') {
    // Already laid out: only keep the cell label style in sync with LABEL.
    const isLabel = w => isFurnace(w) && /Label$/.test(w.name);
    const stale = widgets.filter(w => isLabel(w) &&
      (w.config?.fontSize !== LABEL.size || w.y !== LABEL.y || w.height !== LABEL.h));
    if (!stale.length) return { changed: false, widgets, added: 0, moved: 0 };
    const next = widgets.map(w => !stale.includes(w) ? w
      : { ...w, y: LABEL.y, height: LABEL.h, config: { ...w.config, fontSize: LABEL.size } });
    return { changed: true, widgets: next, added: 0, moved: stale.length };
  }
  const region = widgets.filter(inMachineArea);
  const oldRows = [...new Set(region.filter(w => Math.abs(w.height - OLD_ROW_H) < 0.5).map(w => w.y))]
    .sort((a, b) => a - b);
  assert.equal(oldRows.length, 4, `${spec.name}: expected 4 temperature rows, found ${oldRows.length}`);
  const gridTop = oldRows[0];
  const rowOf = (w) => {
    const r = oldRows.findLastIndex(top => top <= w.y + 0.5);
    assert(r >= 0, `${w.name} is above the temperature grid`);
    return r;
  };
  const moveWidget = (w) => {
    if (isCard(w)) return { ...w, y: CARD_Y, height: CARD_H };
    if (w.y < gridTop - 0.5) return { ...w, y: round(w.y + HEADER_SHIFT) };
    const r = rowOf(w);
    const offset = w.y - oldRows[r];
    if (Math.abs(w.height - OLD_ROW_H) < 0.5) return { ...w, y: NEW_ROW_TOPS[r], height: NEW_ROW_H };
    const y = NEW_ROW_TOPS[r] + offset * NEW_ROW_H / OLD_ROW_H;
    assert(offset + w.height <= OLD_ROW_H + 0.5, `${spec.name} ${w.name} leaves its grid cell`);
    return { ...w, y: round(y) };
  };
  const moved = new Map(region.map(w => [w.id, moveWidget(w)]));
  let z = Math.max(...widgets.map(w => w.zIndex)) + 1;
  const added = spec.furnaces.flatMap((letter, i) =>
    furnaceWidgets(letter, spec.slots[i], spec.width, makeId)).map(w => ({ ...w, zIndex: z++ }));
  const next = widgets.map(w => moved.get(w.id) ?? w).concat(added);
  return { changed: true, widgets: next, added: added.length, moved: moved.size };
}

/** Offline invariants of a planned widget list. Throws on violation. */
export function verifyPlan(widgets, spec) {
  const cards = widgets.filter(isCard);
  assert.equal(cards.length, 2, 'two machine cards');
  for (const card of cards) assert.equal(card.y + card.height, BOTTOM, `${card.name} bottom`);
  for (const w of widgets.filter(inMachineArea)) {
    assert(w.y >= CARD_Y - 0.5 && w.y + w.height <= BOTTOM + 0.5, `${w.name} outside card: y=${w.y} h=${w.height}`);
    if (!isCard(w) && w.y < NEW_ROW_TOPS[0] - 0.5)
      assert(w.y + w.height <= NEW_ROW_TOPS[0] + 0.5, `${w.name} overlaps temperature grid`);
  }
  const grid = widgets.filter(w => inMachineArea(w) && !isCard(w) && w.y >= NEW_ROW_TOPS[0] - 0.5);
  for (const cell of grid.filter(w => Math.abs(w.height - NEW_ROW_H) < 0.5))
    assert(NEW_ROW_TOPS.some(top => Math.abs(cell.y - top) < 0.5), `${cell.name} not on a grid row`);
  const furnaces = widgets.filter(isFurnace);
  const expectedCount = spec.furnaces.length * 18;
  assert.equal(furnaces.length, expectedCount, `${spec.name}: furnace widget count`);
  for (const w of furnaces) {
    assert(w.y >= ROW.y - 0.5 && w.y + w.height <= ROW.y + ROW.h + 0.5, `${w.name} outside furnace row`);
    assert(w.y + w.height < CARD_Y, `${w.name} overlaps machine cards`);
  }
  for (const w of furnaces.filter(f => /^furnace[A-Z]{1,2}$/.test(f.name))) {
    const letter = w.name.slice('furnace'.length);
    assert(spec.furnaces.includes(letter), `unexpected furnace ${letter}`);
    assert(spec.slots.some(x => Math.abs(x - w.x) < 0.5), `${w.name} x not in slots`);
    assert(Math.abs(w.width - spec.width) < 0.5, `${w.name} width`);
  }
  assert.equal(new Set(widgets.map(w => w.id)).size, widgets.length, 'unique widget ids');
  return true;
}

/** Widget-list (GET) shape to the design PUT shape. Bindings and actions are kept whole. */
export function toDesignWidget(w) {
  return {
    id: w.id, name: w.name, type: w.type, parentWidgetId: w.parentWidgetId ?? null,
    position: { x: w.x, y: w.y, width: w.width, height: w.height, rotation: w.rotation ?? 0, zIndex: w.zIndex },
    visible: w.visible ?? true, locked: w.locked ?? false, config: w.config ?? {},
    bindings: (w.bindings ?? []).map(b => ({ id: b.id, tagId: b.tagId, property: b.property,
      bindingType: b.bindingType, config: b.config ?? {} })),
    actions: (w.actions ?? []).map(a => ({ id: a.id, event: a.event, action: a.action,
      target: a.target ?? undefined, config: a.config ?? {}, sortOrder: a.sortOrder ?? 0 })),
  };
}

const counts = widgets => ({
  widgets: widgets.length,
  actions: widgets.reduce((n, w) => n + (w.actions ?? []).length, 0),
  bindings: widgets.reduce((n, w) => n + (w.bindings ?? []).length, 0),
});

function verifySaved(before, after, plan) {
  assert.equal(after.length, before.length + plan.added, 'widget count after save');
  const afterById = new Map(after.map(w => [w.id, w]));
  for (const w of before) {
    const saved = afterById.get(w.id);
    assert(saved, `widget ${w.name} lost`);
    assert.equal(saved.name, w.name, `${w.name} renamed`);
    assert.equal(saved.type, w.type, `${w.name} type changed`);
  }
  const actionIds = new Set(before.flatMap(w => (w.actions ?? []).map(a => a.id)));
  const bindingIds = new Set(before.flatMap(w => (w.bindings ?? []).map(b => b.id)));
  const savedActionIds = new Set(after.flatMap(w => (w.actions ?? []).map(a => a.id)));
  const savedBindingIds = new Set(after.flatMap(w => (w.bindings ?? []).map(b => b.id)));
  for (const id of actionIds) assert(savedActionIds.has(id), `action ${id} lost`);
  for (const id of bindingIds) assert(savedBindingIds.has(id), `binding ${id} lost`);
}

async function login() {
  const creds = JSON.parse(await readFile(resolve(ROOT, '.local/test-designer.json'), 'utf8'));
  let token;
  const api = async (method, path, body) => {
    const res = await fetch(`${BASE}${path}`, {
      method, signal: AbortSignal.timeout(30000),
      headers: { origin: ORIGIN, 'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await res.json();
    if (!res.ok) throw new Error(`${method} ${path}: HTTP ${res.status} ${JSON.stringify(payload.message ?? payload.error)}`);
    return payload.data ?? payload;
  };
  token = (await api('POST', '/auth/login', creds)).accessToken;
  assert(token, 'Missing access token');
  return api;
}

async function applyScreen(api, spec) {
  const screen = await api('GET', `/screens/${spec.id}`);
  const rows = await api('GET', `/widgets?screenId=${spec.id}`);
  const before = rows.items ?? rows;
  const plan = planFurnaceRow(before, spec);
  if (!plan.changed) return { screen: spec.name, status: 'already applied', designVersion: screen.designVersion, ...counts(before) };
  verifyPlan(plan.widgets, spec);
  await api('PUT', `/screens/${spec.id}/design`, {
    expectedVersion: screen.designVersion, widgets: plan.widgets.map(toDesignWidget),
  });
  const savedScreen = await api('GET', `/screens/${spec.id}`);
  const savedRows = await api('GET', `/widgets?screenId=${spec.id}`);
  const after = savedRows.items ?? savedRows;
  verifySaved(before, after, plan);
  verifyPlan(after, spec);
  return { screen: spec.name, status: 'applied', designVersion: `${screen.designVersion} -> ${savedScreen.designVersion}`,
    added: plan.added, moved: plan.moved, before: counts(before), after: counts(after) };
}

/** Synthetic GET-shaped layout of one screen with the same geometry as the real sets. */
export function syntheticScreen(spec) {
  let n = 0;
  const w = (name, type, x, y, width, height) => ({ id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    name, type, x, y, width, height, rotation: 0, zIndex: n, parentWidgetId: null, visible: true, locked: false,
    config: {}, bindings: [{ id: randomUUID(), tagId: randomUUID(), property: 'text', bindingType: 'READ', config: {} }],
    actions: [{ id: randomUUID(), event: 'CLICK', action: 'NAVIGATE_SCREEN', target: null, config: {}, sortOrder: 0 }] });
  const widgets = [w('detailToolbar', 'RECTANGLE', 282, 14, 1608, 41), w('kpi', 'RECTANGLE', 282, 63.4, 1608, 86),
    w('navigation0', 'RECTANGLE', 16, 194, 219, 44)];
  [282, 1092].forEach((cx, k) => {
    widgets.push(w(k ? 'machineCard2' : 'machineCard', 'RECTANGLE', cx, 168.4, 798, 907.6));
    widgets.push(w(`h${k}`, 'TEXT', cx + 13, 180.8, 101.5, 24.1));
    widgets.push(w(`productionCounter${k}`, 'RECTANGLE', cx + 515, 389.5, 270, 84));
    widgets.push(w(`dt${k}`, 'TEXT', cx + 531, 432.5, 29, 10));
    [480.5, 627.4, 774.3, 921.1].forEach((top, r) => {
      for (let c = 0; c < 6; c++) {
        const x = cx + 13 + c * 129.8;
        widgets.push(w(`tempCell${k}_${r}_${c}`, 'RECTANGLE', x, top, 122.8, 141.9));
        widgets.push(w(`span${k}_${r}_${c}`, 'TEXT', x + 18.9, top + 21.5, 51.6, 28));
        widgets.push(w(`strong${k}_${r}_${c}`, 'TEXT', x + 42, top + 88.4, 38.8, 34));
      }
    });
  });
  return { id: spec.id, name: spec.name, designVersion: 1, widgets };
}

async function check(files) {
  const specs = files.length
    ? await Promise.all(files.map(async f => JSON.parse(await readFile(f, 'utf8'))))
    : SCREENS.map(syntheticScreen);
  const results = [];
  for (const screen of specs) {
    const spec = SCREENS.find(s => s.id === screen.id);
    assert(spec, `${screen.name}: not an AC Set screen`);
    const plan = planFurnaceRow(screen.widgets, spec, () => randomUUID());
    assert.equal(plan.changed, true, `${spec.name}: plan expected to change`);
    verifyPlan(plan.widgets, spec);
    const again = planFurnaceRow(plan.widgets, spec);
    assert.equal(again.changed, false, `${spec.name}: second plan must be a no-op`);
    const norm = ws => ws.map(w => [w.id, w.name, w.x, w.y, w.width, w.height, w.zIndex]);
    assert.deepEqual(norm(again.widgets), norm(plan.widgets), `${spec.name}: idempotent`);
    results.push({ screen: spec.name, source: files.length ? 'dump' : 'synthetic', added: plan.added,
      moved: plan.moved, before: counts(screen.widgets), after: counts(plan.widgets), idempotent: true });
  }
  console.log(JSON.stringify({ check: 'pass', results }, null, 2));
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === '--check') return check(args.slice(1));
  const only = args.indexOf('--screen') >= 0 ? args[args.indexOf('--screen') + 1] : null;
  const api = await login();
  const report = [];
  for (const spec of SCREENS.filter(s => !only || s.name === only)) report.push(await applyScreen(api, spec));
  console.log(JSON.stringify(report, null, 2));
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
