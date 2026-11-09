#!/usr/bin/env node
/**
 * Live data for the AC Set screens of project SCADA_SYSTEM:
 *  - Set 1/2 furnace row -> Modbus tags (datasource "SET 1-2"): value texts -> heater/aluminium SP/PV,
 *    card stroke + "SUPPLYING" badge -> SETn_ACTIVE_FURNACE (1/2/3) so the supplying furnace stands out.
 *    Values are right-aligned next to their °C unit so 3-4 digit readings do not overlap it.
 *  - Set 1/2/3 machine cards -> project script machine-info.js (uploaded from ./machine-info.js), run on LOAD
 *    of each machine heading: Product code / Mold ID come from the device API instead of mock text.
 * AC Set 3 (OPC UA) has no furnace tags yet, so its furnace row is left alone.
 *
 * Node >= 22. HTTP only, idempotent: a second run reports "unchanged".
 * Run: node scripts/scada-system/ac-set-furnace-bindings.mjs
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { toDesignWidget } from './ac-set-furnace-row.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const BASE = 'http://localhost:3000/api';
const ORIGIN = 'http://localhost:5173';
const PROJECT = 'f4dc8e24-bb33-4301-9db8-94c955973410';
const DATASOURCE = '5c2b57cb-44b4-42d7-8bc8-360971d8499a'; // SET 1-2 (Modbus TCP)
const SCRIPT_NAME = 'machine-info.js';
const ACTIVE = 'rgb(45, 190, 175)';
const FONT = '"Segoe UI", Arial, sans-serif';

const SETS = [
  { name: 'AC Set 1', id: '67d30746-169e-4f82-84eb-57b0ec6bedc5', furnaces: ['AA', 'AB', 'AC'], active: 'SET1_ACTIVE_FURNACE' },
  { name: 'AC Set 2', id: '72627dc5-32fe-45e3-bf3a-87b44775b8ba', furnaces: ['BA', 'BB', 'BC'], active: 'SET2_ACTIVE_FURNACE' },
  { name: 'AC Set 3', id: '0c6b20d4-4179-4636-a746-7ebae28e8b58', furnaces: [], active: null },
];
/** Machine heading -> the Product code / Mold ID texts of its card (same names on every set). */
const MACHINES = [
  { heading: 'h2', productWidget: 'strong6', moldWidget: 'strong7' },
  { heading: 'h22', productWidget: 'strong32', moldWidget: 'strong33' },
];
/** Cell key -> tag suffix. Liquid = aluminium (AL), setting = SP, actual = PV. */
const CELL_TAGS = {
  liquidSetting: 'AL_TEMP_SP',
  liquidActual: 'AL_TEMP_PV',
  heaterSetting: 'HEATER_TEMP_SP',
  heaterActual: 'HEATER_TEMP_PV',
};
const VALUE = { dx: 4, w: 80, y: 224, h: 36, fontSize: 36 };
const UNIT = { dx: VALUE.dx + VALUE.w + 3, y: 240, w: 28, h: 18, fontSize: 13 };
const CELL = { y: 202, h: 64 };
const LABEL_Y = 207;
const BADGE = { w: 92, h: 22, top: 11, right: 11 };

/** JSON with sorted object keys: Postgres jsonb does not keep key order. */
const stable = v => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);
const isActiveRule =(i, result, otherwise) => ({ rules: [{ op: '==', value: i + 1, result }], defaultResult: otherwise });

function bind(bindings, property, tagId, config) {
  const old = bindings.find(b => b.property === property);
  return [...bindings.filter(b => b.property !== property),
    { ...(old?.id ? { id: old.id } : {}), tagId, property, bindingType: 'READ', config }];
}

/** Returns the full next widget list and how many widgets changed or were added. */
function plan(widgets, set, tags, scriptId) {
  const byName = new Map(widgets.map(w => [w.name, w]));
  const need = (name) => { const w = byName.get(name); assert(w, `${set.name}: missing widget ${name}`); return w; };
  const tag = (name) => { const t = tags.get(name); assert(t, `missing tag ${name}`); return t; };
  const next = new Map(widgets.map(w => [w.id, w]));
  const added = [];
  let z = Math.max(...widgets.map(w => w.zIndex)) + 1;
  const put = (w) => next.set(w.id, w);
  const ensure = (name, type, box, config) => {
    const old = byName.get(name);
    const w = { ...(old ?? { id: randomUUID(), name, type, parentWidgetId: null, rotation: 0, zIndex: z++,
      visible: true, locked: false, bindings: [], actions: [] }), ...box, config: { ...(old?.config ?? {}), ...config } };
    if (old) put(w); else added.push(w);
    return w;
  };

  set.furnaces.forEach((letter, i) => {
    const card = need(`furnace${letter}`);
    const activeTag = tag(set.active).id;
    let cardBindings = bind(card.bindings ?? [], 'borderColor', activeTag, {
      rules: [{ op: '==', value: i + 1, result: ACTIVE }],
      defaultResult: 'rgb(33, 50, 65)',
    });
    cardBindings = bind(cardBindings, 'stroke', activeTag, isActiveRule(i, ACTIVE, 'transparent'));
    put({
      ...card,
      config: { ...card.config, borderWidth: 2, stroke: 'transparent' },
      bindings: cardBindings,
    });

    const title = need(`furnace${letter}_title`);
    const titleBindings = bind(title.bindings ?? [], 'color', activeTag, {
      rules: [{ op: '==', value: i + 1, result: ACTIVE }],
      defaultResult: 'rgb(238, 244, 248)',
    });
    put({ ...title, bindings: titleBindings });

    const bx = card.x + card.width - BADGE.right - BADGE.w, by = card.y + BADGE.top;
    const visible = isActiveRule(i, 1, 0);
    const badge = ensure(`furnace${letter}_supplyingBadge`, 'RECTANGLE', { x: bx, y: by, width: BADGE.w, height: BADGE.h },
      { fill: 'rgb(9, 38, 50)', background: 'rgb(9, 38, 50)', stroke: ACTIVE, radius: 5, opacity: 1,
        borderColor: ACTIVE, borderStyle: 'solid', borderWidth: 1, shadowSize: 'none' });
    const label = ensure(`furnace${letter}_supplyingText`, 'TEXT', { x: bx, y: by + 5, width: BADGE.w, height: 12 },
      { text: 'SUPPLYING', wrap: false, align: 'center', color: ACTIVE, opacity: 1, fontSize: 10, fontFamily: FONT,
        fontWeight: 800, lineHeight: 1.2, letterSpacing: 0.5, verticalAlign: 'top' });
    for (const w of [badge, label]) {
      const current = next.get(w.id) ?? w;
      const withBinding = { ...current, bindings: bind(current.bindings ?? [], 'visible', activeTag, visible) };
      if (added.includes(w)) added[added.indexOf(w)] = withBinding; else put(withBinding);
    }
    for (const [key, suffix] of Object.entries(CELL_TAGS)) {
      const cell = need(`furnace${letter}_${key}Cell`);
      const label = need(`furnace${letter}_${key}Label`);
      const value = need(`furnace${letter}_${key}Value`);
      const unit = need(`furnace${letter}_${key}Unit`);
      put({ ...cell, y: CELL.y, height: CELL.h });
      put({ ...label, y: LABEL_Y, config: { ...label.config, fontSize: 11 } });
      put({ ...value, x: cell.x + VALUE.dx, y: VALUE.y, width: VALUE.w, height: VALUE.h,
        config: { ...value.config, fontSize: VALUE.fontSize, align: 'right', overflow: 'visible' },
        bindings: bind(value.bindings ?? [], 'text', tag(`${letter}_${suffix}`).id, {}) });
      put({ ...unit, x: cell.x + UNIT.dx, y: UNIT.y, width: UNIT.w, height: UNIT.h,
        config: { ...unit.config, fontSize: UNIT.fontSize } });
    }
  });

  for (const m of MACHINES) {
    const heading = need(m.heading);
    need(m.productWidget); need(m.moldWidget);
    const device = String(heading.config.text ?? '').trim();
    assert(/^C-MC\d+-AL$/.test(device), `${set.name}: ${m.heading} is not a machine name: ${device}`);
    const isOurs = a => a.event === 'LOAD' && a.action === 'RUN_SCRIPT' && a.config?.assetId === scriptId;
    const old = (heading.actions ?? []).find(isOurs);
    const action = { ...(old?.id ? { id: old.id } : {}), event: 'LOAD', action: 'RUN_SCRIPT', config: {
      assetId: scriptId, function: 'loadMachineInfo',
      args: { device, productWidget: m.productWidget, moldWidget: m.moldWidget } }, sortOrder: 0 };
    put({ ...heading, actions: [...(heading.actions ?? []).filter(a => !isOurs(a)), action] });
  }

  const list = widgets.map(w => next.get(w.id)).concat(added);
  const same = (a, b) => stable(toDesignWidget(a)) === stable(toDesignWidget(b));
  const changed = widgets.filter(w => !same(w, next.get(w.id))).length + added.length;
  return { list, changed, added: added.length };
}

async function login() {
  const creds = JSON.parse(await readFile(resolve(ROOT, '.local/test-designer.json'), 'utf8'));
  let token;
  const api = async (method, path, body) => {
    const res = await fetch(`${BASE}${path}`, {
      method, signal: AbortSignal.timeout(30000),
      headers: { origin: ORIGIN, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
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

/** Creates or updates the project script from ./machine-info.js; returns its id. */
async function ensureScript(api) {
  const source = await readFile(resolve(HERE, SCRIPT_NAME), 'utf8');
  const list = await api('GET', `/projects/${PROJECT}/code`);
  const old = (list.items ?? list).find(a => a.name === SCRIPT_NAME);
  if (!old) return (await api('POST', `/projects/${PROJECT}/code`, { kind: 'SCRIPT', name: SCRIPT_NAME, source })).id;
  if (old.source !== source)
    await api('PATCH', `/projects/${PROJECT}/code/${old.id}`, { kind: 'SCRIPT', name: SCRIPT_NAME, source, revision: old.revision });
  return old.id;
}

const keyOf = x => `${x.property ?? x.event}:${x.tagId ?? x.action}:${stable(x.config ?? {})}`;

async function main() {
  const api = await login();
  const scriptId = await ensureScript(api);
  const tagList = await api('GET', '/tags');
  const tags = new Map((tagList.items ?? tagList).filter(t => t.datasourceId === DATASOURCE).map(t => [t.name, t]));
  const report = [];
  for (const set of SETS) {
    const screen = await api('GET', `/screens/${set.id}`);
    const rows = await api('GET', `/widgets?screenId=${set.id}`);
    const before = rows.items ?? rows;
    const { list, changed, added } = plan(before, set, tags, scriptId);
    if (!changed) { report.push({ screen: set.name, status: 'unchanged', designVersion: screen.designVersion }); continue; }
    await api('PUT', `/screens/${set.id}/design`, { expectedVersion: screen.designVersion, widgets: list.map(toDesignWidget) });
    const saved = await api('GET', `/screens/${set.id}`);
    const afterRows = await api('GET', `/widgets?screenId=${set.id}`);
    const after = afterRows.items ?? afterRows;
    assert.equal(after.length, before.length + added, `${set.name}: widget count`);
    const afterByName = new Map(after.map(w => [w.name, w]));
    for (const w of list) {
      const got = afterByName.get(w.name);
      assert(got, `${set.name}: ${w.name} lost`);
      const keys = new Set([...(got.bindings ?? []), ...(got.actions ?? [])].map(keyOf));
      for (const x of [...(w.bindings ?? []), ...(w.actions ?? [])]) assert(keys.has(keyOf(x)), `${set.name}: ${w.name} ${keyOf(x)} not saved`);
    }
    const count = (ws, k) => ws.reduce((n, w) => n + (w[k] ?? []).length, 0);
    report.push({ screen: set.name, status: 'saved', designVersion: `${screen.designVersion} -> ${saved.designVersion}`,
      changed, added, bindings: `${count(before, 'bindings')} -> ${count(after, 'bindings')}`,
      actions: `${count(before, 'actions')} -> ${count(after, 'actions')}` });
  }
  console.log(JSON.stringify({ script: scriptId, screens: report }, null, 2));
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
