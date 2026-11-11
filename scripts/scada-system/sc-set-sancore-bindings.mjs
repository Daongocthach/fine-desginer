#!/usr/bin/env node
/**
 * Live data for the SC Set 1/2/3/4 screens (Sandcore, project SCADA_SYSTEM) from datasource "sancore_realtime"
 * (DATABASE_QUERY on [dbo].[sandcore_realtime]).
 *  - Datasource keyColumn -> MACHINE, so each cell is addressed as "<MACHINE>/<TEMPn>".
 *  - One READ tag per used cell, created on the datasource (idempotent: existing externalId is reused).
 *  - Each temperature TEXT widget (strong2..strongN) shows a text template {{value | fallback:"--"}} fed by its tag
 *    (new style; the old "text" property binding is not used).
 *
 * Mapping (widget order top -> bottom, left column first):
 *  - SC Set 1 / SC Set 3: S-MCn-AL-L temp1..9 -> T17..T25 (strong2..strong10);
 *                        S-MCn-AL-R temp1..9 -> T01..T09 (strong11..strong19).
 *  - SC Set 2 (S-MC2-AL, no left/right): temp1..16 -> T01..T16 (strong2..strong17), row by row.
 *
 * Node >= 22. HTTP only. Run: node scripts/scada-system/sc-set-sancore-bindings.mjs
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toDesignWidget } from './ac-set-furnace-row.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'http://localhost:3000/api';
const ORIGIN = 'http://localhost:5173';
const PROJECT = 'f4dc8e24-bb33-4301-9db8-94c955973410';
const DATASOURCE = '6ddad3eb-f3e1-4412-af8d-9c5e98dc6298'; // sancore_realtime
const CONNECTION = 'fe42bdc4-9073-403f-af2e-a3b69e0f25b1';
const KEY_COLUMN = 'machine';

const pair = (machine, from, toStrong) => Array.from({ length: 9 }, (_, i) => ({
  machine, temp: i + 1, strong: toStrong(i),
}));
const SETS = [
  { name: 'SC Set 1', id: '8f2c5ca2-a5b6-43a4-81ea-1b60ff171558', cells: [
    ...pair('S-MC1-AL-L', 'T17', i => `strong${i + 2}`),
    ...pair('S-MC1-AL-R', 'T01', i => `strong${i + 11}`),
  ] },
  { name: 'SC Set 2', id: '9d955ee7-0b1c-47d4-974d-824028917645', cells: Array.from({ length: 16 }, (_, i) => ({
    machine: 'S-MC2-AL', temp: i + 1, strong: `strong${i + 2}`,
  })) },
  { name: 'SC Set 3', id: 'd897a860-5f18-492f-8939-670bf8908bfc', cells: [
    ...pair('S-MC3-AL-L', 'T17', i => `strong${i + 2}`),
    ...pair('S-MC3-AL-R', 'T01', i => `strong${i + 11}`),
  ] },
  { name: 'SC Set 4', id: 'a7032c45-89b1-487b-b8a8-39f6081ebee1', cells: [
    ...pair('S-MC4-AL-L', 'T17', i => `strong${i + 2}`),
    ...pair('S-MC4-AL-R', 'T01', i => `strong${i + 11}`),
  ] },
];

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

const stable = v => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);
const sanitize = s => s.replace(/[^\p{L}\p{N}_.]/gu, '_').slice(0, 150);

/** Sets keyColumn so that each cell address is "<MACHINE>/<column>". Keeps the other config fields. */
async function ensureKeyColumn(api) {
  const ds = await api('GET', `/projects/${PROJECT}/datasources/${DATASOURCE}`);
  if (ds.config?.keyColumn === KEY_COLUMN) return { ds, status: 'unchanged' };
  const config = { ...(ds.config ?? {}), keyColumn: KEY_COLUMN };
  await api('PATCH', `/projects/${PROJECT}/datasources/${DATASOURCE}`, { name: ds.name, type: ds.type, externalId: ds.externalId, config });
  ds.config = config;
  return { ds, status: 'updated' };
}

/** Runs the saved SELECT once so every needed cell is verified before tags are created. */
async function loadRows(api, sql) {
  const res = await api('POST', `/projects/${PROJECT}/database-connections/${CONNECTION}/query`, { query: sql, maxRows: 100 });
  assert(res.success !== false, `query failed: ${res.message ?? res.errorCode}`);
  const columns = res.columns.map(c => c.key);
  return { columns, rows: res.rows };
}

async function ensureTags(api, cells, columns, rows) {
  const allTags = await api('GET', '/tags');
  const existing = new Map((allTags.items ?? allTags).filter(t => t.datasourceId === DATASOURCE)
    .map(t => [t.externalId, t]));
  const tagIds = new Map();
  let created = 0;
  for (const c of cells) {
    const column = `temp${c.temp}`;
    assert(columns.includes(column), `missing column ${column}`);
    const matches = rows.filter(r => String(r[KEY_COLUMN]) === c.machine);
    assert.equal(matches.length, 1, `${c.machine} must match exactly one row, got ${matches.length}`);
    const externalId = `${c.machine}/${column}`;
    const old = existing.get(externalId);
    if (old) { tagIds.set(externalId, old.id); continue; }
    const tag = await api('POST', '/tags', {
      projectId: PROJECT, datasourceId: DATASOURCE, externalId, address: externalId,
      name: sanitize(['sancore_realtime', c.machine, column].join('.')), dataType: 'Double', access: 'READ',
      unit: '°C',
    });
    tagIds.set(externalId, tag.id);
    created++;
  }
  return { tagIds, created };
}

/** New style: the text is a template fed by the tag, with "--" when there is no reading. */
const TEMPLATE_ALIAS = 'value';
const textTemplate = tagId => ({
  version: 1,
  source: `{{${TEMPLATE_ALIAS} | fallback:"--"}}`,
  variables: [{ alias: TEMPLATE_ALIAS, tagId }],
});

async function bindScreen(api, set, tagIds) {
  const screen = await api('GET', `/screens/${set.id}`);
  const rows = await api('GET', `/widgets?screenId=${set.id}`);
  const before = rows.items ?? rows;
  const byName = new Map(before.map(w => [w.name, w]));
  let changed = 0;
  const next = before.map(w => {
    const cell = set.cells.find(c => c.strong === w.name);
    if (!cell) return w;
    const tagId = tagIds.get(`${cell.machine}/temp${cell.temp}`);
    assert(tagId, `${set.name}: no tag for ${cell.machine}/temp${cell.temp}`);
    const want = textTemplate(tagId);
    const sameTemplate = stable(w.config?.textTemplate) === stable(want);
    const legacy = (w.bindings ?? []).some(b => b.property === 'text');
    if (sameTemplate && !legacy) return w;
    changed++;
    return { ...w, config: { ...(w.config ?? {}), textTemplate: want },
      bindings: (w.bindings ?? []).filter(b => b.property !== 'text') };
  });
  for (const cell of set.cells) assert(byName.get(cell.strong), `${set.name}: missing widget ${cell.strong}`);
  if (!changed) return { screen: set.name, status: 'unchanged', bound: set.cells.length };
  await api('PUT', `/screens/${set.id}/design`, { expectedVersion: screen.designVersion, widgets: next.map(toDesignWidget) });
  const after = await api('GET', `/widgets?screenId=${set.id}`);
  const afterList = after.items ?? after;
  assert.equal(afterList.length, before.length, `${set.name}: widget count`);
  for (const cell of set.cells) {
    const w = afterList.find(x => x.name === cell.strong);
    const tpl = w.config?.textTemplate;
    assert.equal(tpl?.variables?.[0]?.tagId, tagIds.get(`${cell.machine}/temp${cell.temp}`), `${set.name}: ${cell.strong} template`);
    assert(!(w.bindings ?? []).some(b => b.property === 'text'), `${set.name}: ${cell.strong} still has legacy text binding`);
  }
  return { screen: set.name, status: 'updated', changed, bound: set.cells.length };
}

async function main() {
  const api = await login();
  const { ds, status } = await ensureKeyColumn(api);
  const { columns, rows } = await loadRows(api, ds.config.sql);
  const cells = SETS.flatMap(s => s.cells);
  const { tagIds, created } = await ensureTags(api, cells, columns, rows);
  const report = [{ step: 'keyColumn', status }, { step: 'tags', created, total: tagIds.size }];
  for (const set of SETS) report.push(await bindScreen(api, set, tagIds));
  console.table(report);
}

main().catch(err => { console.error(err); process.exit(1); });
