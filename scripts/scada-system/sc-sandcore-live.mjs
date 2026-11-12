#!/usr/bin/env node
/**
 * Live Sandcore data from the REST APIs of the reference backend (project SCADA_SYSTEM), no database reads:
 *  - REST APIs (bearer sandcore_token, like sandcore_products): sandcore_realtime, sandcore_running_products,
 *    sandcore_temperature_configs, sandcore_add_product (POST products), sandcore_product_settings (POST product-settings).
 *  - sandcore_realtime is keyed by "machine" (rows at "data"), so it also feeds tags "<machine>/<column>".
 *    The temperature texts of the "SC Set N – 1/2 khối" layouts move from the tags of the DATABASE_QUERY datasource
 *    "sancore_realtime" to the same cells of sandcore_realtime. The old datasource is left unused (it cannot be
 *    deleted while the project is RUNNING).
 *  - Sandcore overview: uploads sandcore-overview.js (LOAD of the page title); the widgets it writes get unique names
 *    (scConnectedCount, scSet1Badge, scMc1Status, ...) so they never collide with the master layout; badge texts are
 *    centred on their badge; Add Product opens the "Thêm mã hàng" popup like the SC Set screens.
 *  - Uploads sandcore-products.js (APPLY posts product-settings) and add-product.js (Apply posts products); the popup
 *    Apply button runs addProduct only (the script closes the popup on success and shows errors otherwise).
 *
 * Node >= 22. HTTP only, idempotent. Run: node scripts/scada-system/sc-sandcore-live.mjs
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toDesignWidget } from './ac-set-furnace-row.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const BASE = 'http://localhost:3000/api';
const ORIGIN = 'http://localhost:5173';
const PROJECT = 'f4dc8e24-bb33-4301-9db8-94c955973410';
const OVERVIEW = '8421d3cb-a3e6-4ec3-9080-9124fd4e8d2b';
const POPUP = 'baeca632-f80c-49b2-b1fe-2b6200c50d18'; // Thêm mã hàng
const MASTER = '12d03235-8db3-423c-a346-8c41a1edebca'; // Layout - Main
const OLD_REALTIME = 'sancore_realtime';
const REF = 'http://192.168.8.56:5173/api';
const EMPTY = '---';

const json = { 'Content-Type': 'application/json' };
const APIS = [
  { name: 'sandcore_realtime', url: `${REF}/sandcore/realtime`, rowsPath: 'data', keyColumn: 'machine', pollIntervalMs: 2000,
    description: 'Realtime máy sandcore: connect, status_mc, temp1..temp16 (tag theo machine)' },
  { name: 'sandcore_running_products', url: `${REF}/sandcore/running-products`, description: 'Mã hàng đang chạy theo setno' },
  { name: 'sandcore_temperature_configs', url: `${REF}/sandcore/product-temperature-configs`, description: 'Số điểm nhiệt left/right theo mã hàng' },
  { name: 'sandcore_add_product', url: `${REF}/sandcore/products`, method: 'POST', headers: json,
    body: '{"product":"{{product}}"}', description: 'Thêm mã hàng { product }' },
  { name: 'sandcore_product_settings', url: `${REF}/sandcore/product-settings`, method: 'POST', headers: json,
    body: '{"setno":{{setno}},"product":"{{product}}"}', description: 'Áp mã hàng cho set { setno, product }' },
];
const SCRIPTS = ['sandcore-overview.js', 'sandcore-products.js', 'add-product.js'];

/** Overview widgets: current name -> unique name. Badge pairs are [background, text]. */
const COUNTS = { strong: 'scConnectedCount', strong3: 'scRunningCount', strong6: 'scAlarmCount' };
const CARDS = [
  { badge: ['statusBadgeStatusDisconnected', 'statusBadgeStatusDisconnected2'], edge: 'setCardActiveSetSandcoreOverviewSetDisconnectedBorderLeft',
    product: 'strong7', status: ['statusBadgeStatusStopped', 'statusBadgeStatusStopped2'], machineProduct: 'strong9', points: 'b2' },
  { badge: ['statusBadgeStatusDisconnected3', 'statusBadgeStatusDisconnected4'], edge: 'setCardActiveSetSandcoreOverviewSetDisconnected2BorderLeft',
    product: 'strong10', status: ['statusBadgeStatusStopped3', 'statusBadgeStatusStopped4'], machineProduct: 'strong12', points: 'b4' },
  { badge: ['statusBadgeStatusDisconnected5', 'statusBadgeStatusDisconnected6'], edge: 'setCardActiveSetSandcoreOverviewSetDisconnected3BorderLeft',
    product: 'strong13', status: ['statusBadgeStatusStopped5', 'statusBadgeStatusStopped6'], machineProduct: 'strong15', points: 'b6' },
  { badge: ['statusBadgeStatusDisconnected7', 'statusBadgeStatusDisconnected8'], edge: 'setCardActiveSetSandcoreOverviewSetDisconnected4BorderLeft',
    product: 'strong16', status: ['statusBadgeStatusStopped7', 'statusBadgeStatusStopped8'], machineProduct: 'strong18', points: 'b8' },
];

const stable = v => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);
const items = r => r.items ?? r;
const sanitize = s => s.replace(/[^A-Za-z0-9_.]/g, '_');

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

/** Creates or updates each REST API; returns name -> datasource. */
async function ensureApis(api) {
  const report = {};
  for (const a of APIS) {
    const config = {
      url: a.url, method: a.method ?? 'GET', auth: { type: 'bearer', variable: 'sandcore_token' }, headers: a.headers ?? {},
      body: a.body ?? null, bodyType: 'raw', rowsPath: a.rowsPath ?? '', keyColumn: a.keyColumn ?? null, formFields: [],
      pollIntervalMs: a.pollIntervalMs ?? 5000, saveToVariables: [], description: a.description,
    };
    const old = (await api('GET', `/projects/${PROJECT}/datasources`)).find(d => d.name === a.name);
    if (!old) {
      await api('POST', `/projects/${PROJECT}/datasources`, { name: a.name, externalId: randomUUID(), type: 'HTTP_API', config });
      report[a.name] = 'created';
    } else if (stable(old.config) !== stable(config)) {
      await api('PATCH', `/projects/${PROJECT}/datasources/${old.id}`, { config });
      report[a.name] = 'updated';
    } else report[a.name] = 'unchanged';
  }
  const all = await api('GET', `/projects/${PROJECT}/datasources`);
  return { report, byName: new Map(all.map(d => [d.name, d])) };
}

async function ensureScripts(api) {
  const ids = {};
  for (const name of SCRIPTS) {
    const source = await readFile(resolve(HERE, name), 'utf8');
    const old = items(await api('GET', `/projects/${PROJECT}/code`)).find(a => a.name === name);
    if (!old) ids[name] = (await api('POST', `/projects/${PROJECT}/code`, { kind: 'SCRIPT', name, source })).id;
    else {
      if (old.source !== source) await api('PATCH', `/projects/${PROJECT}/code/${old.id}`, { kind: 'SCRIPT', name, source, revision: old.revision });
      ids[name] = old.id;
    }
  }
  return ids;
}

/** Saves `plan(widgets)` when it changed something; returns the number of changed widgets. */
async function saveScreen(api, screenId, plan) {
  const screen = await api('GET', `/screens/${screenId}`);
  const before = items(await api('GET', `/widgets?screenId=${screenId}`));
  const next = plan(before);
  const changed = before.filter((w, i) => stable(toDesignWidget(w)) !== stable(toDesignWidget(next[i]))).length;
  if (changed) await api('PUT', `/screens/${screenId}/design`, { expectedVersion: screen.designVersion, widgets: next.map(toDesignWidget) });
  const after = items(await api('GET', `/widgets?screenId=${screenId}`));
  assert.equal(after.length, before.length, `${screen.name}: widget count`);
  return { name: screen.name, changed, after };
}

/** Finds a widget by its new name, else by its old one, and gives it the new name. */
function finder(widgets) {
  const byName = new Map(widgets.map(w => [w.name, w]));
  return (from, to = from) => {
    const w = byName.get(to) ?? byName.get(from);
    assert(w, `missing widget ${from}`);
    return w.id;
  };
}

function planOverview(widgets, scripts, masterNames) {
  const find = finder(widgets);
  const next = new Map(widgets.map(w => [w.id, structuredClone(w)]));
  const edit = (from, to, fn = w => w) => { const w = next.get(find(from, to)); next.set(w.id, fn({ ...w, name: to })); return next.get(w.id); };
  const text = t => w => ({ ...w, config: { ...w.config, text: t } });
  const centreOn = bg => w => ({ ...w, x: bg.x, width: bg.width, config: { ...w.config, align: 'center' } });
  const action = (event, actionName, config, target) => ({ event, action: actionName, ...(target ? { target } : {}), config, sortOrder: 0 });
  const keepIds = (old, list) => list.map((a, i) => {
    const same = (old ?? []).find(o => o.event === a.event && o.action === a.action && (o.target ?? null) === (a.target ?? null)
      && (o.config?.function ?? null) === (a.config?.function ?? null));
    return { ...a, sortOrder: i, ...(same?.id ? { id: same.id } : {}) };
  });

  for (const [from, to] of Object.entries(COUNTS)) edit(from, to, text('-'));
  CARDS.forEach((c, i) => {
    const n = i + 1;
    const bg = edit(c.badge[0], `scSet${n}Badge`);
    edit(c.badge[1], `scSet${n}BadgeText`, centreOn(bg));
    edit(c.edge, `scSet${n}Edge`);
    edit(c.product, `scSet${n}Product`, text(EMPTY));
    const st = edit(c.status[0], `scMc${n}Status`);
    edit(c.status[1], `scMc${n}StatusText`, centreOn(st));
    edit(c.machineProduct, `scMc${n}Product`, text(EMPTY));
    edit(c.points, `scMc${n}TempPoints`, text(EMPTY));
  });
  edit('h1', 'h1', w => ({ ...w, actions: keepIds(w.actions, [
    ...(w.actions ?? []).filter(a => a.config?.assetId !== scripts['sandcore-overview.js']),
    action('LOAD', 'RUN_SCRIPT', { assetId: scripts['sandcore-overview.js'], function: 'loadSandcoreOverview' }),
  ]) }));
  edit('addProductButton', 'addProductButton', w => ({ ...w, actions: keepIds(w.actions, [
    action('CLICK', 'OPEN_POPUP', {}, POPUP),
    action('CLICK', 'RUN_SCRIPT', { assetId: scripts['add-product.js'], function: 'loadProducts' }),
  ]) }));

  const list = widgets.map(w => next.get(w.id));
  for (const w of list) if (/^sc[A-Z]/.test(w.name)) assert(!masterNames.has(w.name), `${w.name} collides with the master layout`);
  return list;
}

function planPopup(widgets, scripts) {
  const id = finder(widgets)('btnApply');
  return widgets.map(w => w.id !== id ? w : { ...w, actions: [{
    ...(w.actions ?? []).find(a => a.action === 'RUN_SCRIPT'), event: 'CLICK', action: 'RUN_SCRIPT',
    config: { assetId: scripts['add-product.js'], function: 'addProduct' }, sortOrder: 0 }] });
}

/** Old DB tag id -> tag of the same cell on sandcore_realtime (created when missing). */
async function realtimeTags(api, oldDs, newDs, usedOldIds) {
  const tags = items(await api('GET', '/tags'));
  const old = new Map(tags.filter(t => t.datasourceId === oldDs.id).map(t => [t.id, t]));
  const existing = new Map(tags.filter(t => t.datasourceId === newDs.id).map(t => [t.address, t]));
  const map = new Map();
  let created = 0;
  for (const oldId of usedOldIds) {
    const o = old.get(oldId);
    assert(o, `tag ${oldId} is not a ${OLD_REALTIME} tag`);
    let tag = existing.get(o.address);
    if (!tag) {
      const [machine, column] = decodeURIComponent(o.address).split('/');
      tag = await api('POST', '/tags', {
        projectId: PROJECT, datasourceId: newDs.id, externalId: o.address, address: o.address,
        name: sanitize(['sandcore_realtime', machine, column].join('.')), dataType: o.dataType ?? 'Double', access: 'READ', unit: o.unit ?? '°C',
      });
      existing.set(tag.address, tag);
      created++;
    }
    map.set(oldId, tag.id);
  }
  return { map, created };
}

const templateTagIds = w => (w.config?.textTemplate?.variables ?? []).map(v => v.tagId).filter(Boolean);

async function main() {
  const api = await login();
  const { report, byName } = await ensureApis(api);
  const scripts = await ensureScripts(api);
  const masterNames = new Set(items(await api('GET', `/widgets?screenId=${MASTER}`)).map(w => w.name));
  const result = { apis: report, screens: {} };

  const overview = await saveScreen(api, OVERVIEW, ws => planOverview(ws, scripts, masterNames));
  result.screens[overview.name] = overview.changed;
  const popup = await saveScreen(api, POPUP, ws => planPopup(ws, scripts));
  result.screens[popup.name] = popup.changed;

  const oldDs = byName.get(OLD_REALTIME), newDs = byName.get('sandcore_realtime');
  const screens = items(await api('GET', `/screens?projectId=${PROJECT}`)).filter(s => /^SC Set \d – \d khối$/.test(s.name));
  assert.equal(screens.length, 8, 'SC Set layout screens');
  let tagsCreated = 0;
  for (const s of screens) {
    const widgets = items(await api('GET', `/widgets?screenId=${s.id}`));
    const used = oldDs ? new Set(widgets.flatMap(templateTagIds)) : new Set();
    const oldIds = new Set(oldDs ? items(await api('GET', '/tags')).filter(t => t.datasourceId === oldDs.id).map(t => t.id) : []);
    const toMove = [...used].filter(id => oldIds.has(id));
    const { map, created } = await realtimeTags(api, oldDs, newDs, toMove);
    tagsCreated += created;
    const saved = await saveScreen(api, s.id, ws => ws.map(w => {
      const vars = w.config?.textTemplate?.variables;
      if (!vars?.some(v => map.has(v.tagId))) return w;
      return { ...w, config: { ...w.config, textTemplate: { ...w.config.textTemplate,
        variables: vars.map(v => (map.has(v.tagId) ? { ...v, tagId: map.get(v.tagId) } : v)) } } };
    }));
    assert(!saved.after.some(w => templateTagIds(w).some(id => oldIds.has(id))), `${s.name}: still uses ${OLD_REALTIME}`);
    result.screens[s.name] = saved.changed;
  }
  result.realtimeTagsCreated = tagsCreated;
  if (oldDs) result.oldDatasourceUsage = (await api('GET', `/projects/${PROJECT}/datasources/${oldDs.id}/usage`)).bindingCount;
  console.log(JSON.stringify(result, null, 1));
}

main().catch(error => { console.error(error); process.exit(1); });
