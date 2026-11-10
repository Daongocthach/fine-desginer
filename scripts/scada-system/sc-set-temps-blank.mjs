#!/usr/bin/env node
/**
 * SC Set 1/2/3 (Sandcore, project SCADA_SYSTEM): the mold temperature values T01-T09 / T17-T25 were
 * static mock numbers. Replace every mock reading (TEXT widget whose text is a decimal number) with "---"
 * so the screen shows "no value" until tags are bound.
 *
 * Node >= 22. HTTP only, idempotent: a second run reports "unchanged".
 * Run: node scripts/scada-system/sc-set-temps-blank.mjs
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { toDesignWidget } from './ac-set-furnace-row.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'http://localhost:3000/api';
const ORIGIN = 'http://localhost:5173';
const EMPTY = '--';
const MOCK_READING = /^(-?\d+\.\d+|---)$/;
/** Temperature value cells are named strong2..strong19; header cells ("strong 1", "sandcoreSetNumber 1") are not. */
const VALUE_CELL = /^strong\d+$/;

const SCREENS = [
  { name: 'SC Set 1', id: '8f2c5ca2-a5b6-43a4-81ea-1b60ff171558' },
  { name: 'SC Set 2', id: '9d955ee7-0b1c-47d4-974d-824028917645' },
  { name: 'SC Set 3', id: 'd897a860-5f18-492f-8939-670bf8908bfc' },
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

const isMock = w => w.type === 'TEXT' && VALUE_CELL.test(w.name) && MOCK_READING.test(String(w.config?.text ?? '').trim());

async function main() {
  const api = await login();
  const report = [];
  for (const s of SCREENS) {
    const screen = await api('GET', `/screens/${s.id}`);
    const rows = await api('GET', `/widgets?screenId=${s.id}`);
    const before = rows.items ?? rows;
    const targets = before.filter(isMock);
    if (!targets.length) { report.push({ screen: s.name, status: 'unchanged' }); continue; }
    const ids = new Set(targets.map(w => w.id));
    const list = before.map(w => ids.has(w.id) ? { ...w, config: { ...w.config, text: EMPTY } } : w);
    await api('PUT', `/screens/${s.id}/design`, { expectedVersion: screen.designVersion, widgets: list.map(toDesignWidget) });
    const afterRows = await api('GET', `/widgets?screenId=${s.id}`);
    const after = afterRows.items ?? afterRows;
    assert.equal(after.length, before.length, `${s.name}: widget count`);
    assert.equal(after.filter(isMock).length, 0, `${s.name}: mock readings left`);
    for (const id of ids) assert.equal(after.find(w => w.id === id)?.config?.text, EMPTY, `${s.name}: ${id}`);
    report.push({ screen: s.name, status: 'updated', blanked: ids.size, widgets: after.length });
  }
  console.table(report);
}

main().catch(err => { console.error(err); process.exit(1); });
