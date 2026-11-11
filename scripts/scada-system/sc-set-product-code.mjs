#!/usr/bin/env node
/**
 * Product code of SC Set 1/2/3/4 (project SCADA_SYSTEM):
 *  - uploads scripts/scada-system/sandcore-products.js as the project script "sandcore-products.js"
 *    (options from running_products; first code is the default; N/A when the API has no code);
 *  - sets the widgets sET1..4ProductCode to the N/A default so the dropdown never shows "auto".
 *  - clears flipY on the SELECT widgets (a flipped widget draws its text upside down).
 *
 * Node >= 22. HTTP only, idempotent. Run: node scripts/scada-system/sc-set-product-code.mjs
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toDesignWidget } from './ac-set-furnace-row.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const BASE = 'http://localhost:3000/api';
const ORIGIN = 'http://localhost:5173';
const PROJECT = 'f4dc8e24-bb33-4301-9db8-94c955973410';
const SCRIPT_NAME = 'sandcore-products.js';
const FALLBACK = 'N/A';
const SCREENS = [
  { name: 'SC Set 1', id: '8f2c5ca2-a5b6-43a4-81ea-1b60ff171558', widget: 'sET1ProductCode' },
  { name: 'SC Set 2', id: '9d955ee7-0b1c-47d4-974d-824028917645', widget: 'sET2ProductCode' },
  { name: 'SC Set 3', id: 'd897a860-5f18-492f-8939-670bf8908bfc', widget: 'sET3ProductCode' },
  { name: 'SC Set 4', id: 'a7032c45-89b1-487b-b8a8-39f6081ebee1', widget: 'sET4ProductCode' },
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

async function uploadScript(api) {
  const source = await readFile(resolve(HERE, SCRIPT_NAME), 'utf8');
  const list = await api('GET', `/projects/${PROJECT}/code`);
  const old = (list.items ?? list).find(a => a.name === SCRIPT_NAME);
  if (!old) { await api('POST', `/projects/${PROJECT}/code`, { kind: 'SCRIPT', name: SCRIPT_NAME, source }); return 'created'; }
  if (old.source === source) return 'unchanged';
  await api('PATCH', `/projects/${PROJECT}/code/${old.id}`, { kind: 'SCRIPT', name: SCRIPT_NAME, source, revision: old.revision });
  return 'updated';
}

async function setDefault(api, s) {
  const screen = await api('GET', `/screens/${s.id}`);
  const rows = await api('GET', `/widgets?screenId=${s.id}`);
  const before = rows.items ?? rows;
  const target = before.find(w => w.name === s.widget);
  assert(target, `${s.name}: missing widget ${s.widget}`);
  const options = [{ label: FALLBACK, value: FALLBACK }];
  if (target.config?.value === FALLBACK && JSON.stringify(target.config?.options) === JSON.stringify(options) && !('flipY' in (target.config ?? {})))
    return { screen: s.name, status: 'unchanged' };
  const list = before.map(w => {
    if (w.id !== target.id) return w;
    const { flipY, ...config } = w.config ?? {};
    return { ...w, config: { ...config, value: FALLBACK, options } };
  });
  await api('PUT', `/screens/${s.id}/design`, { expectedVersion: screen.designVersion, widgets: list.map(toDesignWidget) });
  const after = (await api('GET', `/widgets?screenId=${s.id}`)).items ?? (await api('GET', `/widgets?screenId=${s.id}`));
  const saved = after.find(w => w.name === s.widget);
  assert.equal(saved?.config?.value, FALLBACK, `${s.name}: value not saved`);
  return { screen: s.name, status: 'updated' };
}

async function main() {
  const api = await login();
  const report = [{ step: 'script', status: await uploadScript(api) }];
  for (const s of SCREENS) report.push(await setDefault(api, s));
  console.table(report);
}

main().catch(err => { console.error(err); process.exit(1); });
