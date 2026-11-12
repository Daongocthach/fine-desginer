#!/usr/bin/env node
/**
 * Back to Login when the plant API session ends (project SCADA_SYSTEM):
 *  - uploads ./session-guard.js as the project script "session-guard.js";
 *  - the user name text ("System Administrator", widget "span") of the master layout "Layout - Main" runs
 *    guardSession on LOAD, so every page that uses the master checks auth_me every 30 s.
 *
 * Node >= 22. HTTP only, idempotent. Run: node scripts/scada-system/sc-session-guard.mjs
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
const MASTER = '12d03235-8db3-423c-a346-8c41a1edebca'; // Layout - Main
const HOST = 'span'; // "System Administrator"
const SCRIPT_NAME = 'session-guard.js';

const stable = v => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);
const items = r => r.items ?? r;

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

async function ensureScript(api) {
  const source = await readFile(resolve(HERE, SCRIPT_NAME), 'utf8');
  const old = items(await api('GET', `/projects/${PROJECT}/code`)).find(a => a.name === SCRIPT_NAME);
  if (!old) return (await api('POST', `/projects/${PROJECT}/code`, { kind: 'SCRIPT', name: SCRIPT_NAME, source })).id;
  if (old.source !== source)
    await api('PATCH', `/projects/${PROJECT}/code/${old.id}`, { kind: 'SCRIPT', name: SCRIPT_NAME, source, revision: old.revision });
  return old.id;
}

async function main() {
  const api = await login();
  const scriptId = await ensureScript(api);
  const screen = await api('GET', `/screens/${MASTER}`);
  const before = items(await api('GET', `/widgets?screenId=${MASTER}`));
  const hosts = before.filter(w => w.name === HOST);
  assert.equal(hosts.length, 1, `one ${HOST} widget on the master`);
  assert.equal(hosts[0].config?.text, 'System Administrator', `${HOST} is not the user name text`);

  const isOurs = a => a.event === 'LOAD' && a.action === 'RUN_SCRIPT' && a.config?.assetId === scriptId;
  const next = before.map(w => {
    if (w.id !== hosts[0].id) return w;
    const old = (w.actions ?? []).find(isOurs);
    return { ...w, actions: [...(w.actions ?? []).filter(a => !isOurs(a)), { ...(old?.id ? { id: old.id } : {}),
      event: 'LOAD', action: 'RUN_SCRIPT', config: { assetId: scriptId, function: 'guardSession' }, sortOrder: 0 }] };
  });
  const changed = before.filter((w, i) => stable(toDesignWidget(w)) !== stable(toDesignWidget(next[i]))).length;
  if (changed) await api('PUT', `/screens/${MASTER}/design`, { expectedVersion: screen.designVersion, widgets: next.map(toDesignWidget) });

  const after = items(await api('GET', `/widgets?screenId=${MASTER}`));
  assert.equal(after.length, before.length, 'widget count');
  assert((after.find(w => w.name === HOST).actions ?? []).some(isOurs), 'LOAD action not saved');
  console.log(JSON.stringify({ script: scriptId, master: changed ? 'updated' : 'unchanged' }));
}

main().catch(error => { console.error(error); process.exit(1); });
